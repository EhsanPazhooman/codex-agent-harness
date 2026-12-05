import type { BigIntStats } from 'node:fs';
import * as fs from 'node:fs/promises';
import { join, posix } from 'node:path';
import { InfrastructureError } from '../infrastructure/errors';
import { hashBytes } from '../infrastructure/hashing';
import type { ProjectRoot } from '../infrastructure/paths';
import { parseYaml, serializeYaml } from '../infrastructure/yaml';
import { decodeUtf8 } from '../installer/observation';
import { hasLocalSyncOwner, migrationLease, validateSyncLock, type SyncLock } from '../sync';
import { probeUpgradeStage, sameStamp } from '../sync/observation';
import { HARNESS, LOCK, UPGRADE_STAGING } from '../sync/paths';
import { readReview } from '../upgrade/executor';
import { equal, frame, image, JOURNAL, LEASE_WITNESS, publishedStamp, SLOT_KINDS, stableIdentity, stamp, type Image } from '../upgrade/journal';
import { inspectPath, progressFile, UpgradeFiles } from '../upgrade/transaction-fs';
import type { UpgradeRecoveryAction, UpgradeRecoveryDecision, UpgradeReview } from '../upgrade/types';
import { refuseMigration } from './execution';
import { fixtureCandidateMeaning, fixtureCandidates, fixtureContract, FIXTURE_TARGETS } from './fixture-contract';
import { MIGRATION_JOURNAL_LIMIT, parseMigrationJournal, progressBytes, routeIdentity, type MigrationJournal } from './fixture-journal';
import { assertFixtureRoot, fixtureDataset, observeFixture, readFixtureFile, sameFixture, type FixtureObservation } from './fixture-observation';
import { definitionHash } from './registry';

const applyingSource = frame('backup', 3);
const committedSource = frame('backup', 4);
const changed = () => refuseMigration('MIGRATION_OBSERVATION_CHANGED');
const uncertain = () => refuseMigration('MIGRATION_RECOVERY_REQUIRED');
const stagePath = (root: ProjectRoot) => join(root.canonical, UPGRADE_STAGING);
const imageMatches = (a: Image, b: Image) => a.hash === b.hash && equal(publishedStamp(a.stamp), publishedStamp(b.stamp));
const boundDirectory = (stat: BigIntStats, expected: readonly string[]) =>
  equal(stableIdentity(stamp(stat)), stableIdentity(expected));

async function preview(root: ProjectRoot, lock?: SyncLock) {
  const observed = await observeFixture(root, lock ? {lock} : undefined);
  if (observed.anchors.stage) return changed();
  const candidate = fixtureCandidates(fixtureDataset(observed));
  const paths = FIXTURE_TARGETS.map(path => ({path, originalHash: observed.files.get(path)!.fact.hash,
    candidateHash: candidate.documents.find(doc => doc.path === path)!.hash}));
  const report = {status: 'review_required' as const, contract: fixtureContract, paths, profile: observed.profile,
    semanticHash: candidate.semanticHash, preservation: candidate.preservation, datasetValidationPerformed: true as const};
  const fingerprint = definitionHash('harness-migration-fixture-review-v1', [root.canonical, observed.beforeWriteFacts,
    observed.package, stamp(observed.anchors.harness), report]);
  return {observed, candidate, report, fingerprint};
}

/** Internal disposable-fixture entry. The production facade has no reference to it. */
export async function planMigrationFixture(root: string) {
  const value = await preview(await assertFixtureRoot(root));
  return {...value.report, reviewFingerprint: value.fingerprint};
}

class FixtureTransaction {
  readonly #gate: ReturnType<typeof migrationLease.observe>;
  constructor(readonly root: ProjectRoot, readonly lock: SyncLock, readonly files: UpgradeFiles) {
    this.#gate = migrationLease.observe(root, lock);
  }
  checkLease = async () => {
    const state = await this.#gate();
    if (!state.staged || state.stateHash !== null) return uncertain();
  };
  observe = () => observeFixture(this.root, {lock: this.lock});

  async publishProgress(sourceName: string, phase: 'applying' | 'committed', expected: Image, journalFile: Image) {
    const source = join(stagePath(this.root), sourceName);
    const targetName = progressFile(phase);
    const target = join(stagePath(this.root), targetName);
    await this.checkLease();
    await this.files.read(JOURNAL, journalFile);
    await this.files.read(sourceName, expected);
    await fs.link(source, target);
    await this.checkLease();
    await verifyPair(source, target, expected);
    await fs.unlink(source);
    const confirmed = await this.files.read(targetName);
    if (!imageMatches(confirmed.fact, expected)) return uncertain();
    await this.files.flushDirectory(stagePath(this.root), this.files.stageStat);
    return confirmed.fact;
  }

  async replace(entry: MigrationJournal['entries'][number], original: Image, desired: Image, index: number,
    parent: BigIntStats, phase: 'publish' | 'restore') {
    if (entry.path !== FIXTURE_TARGETS[index]) return uncertain();
    const target = join(this.root.canonical, entry.path);
    const directory = join(this.root.canonical, posix.dirname(entry.path));
    const slot = frame(phase, index);
    const source = join(stagePath(this.root), slot);
    await this.checkLease();
    await this.files.read(slot, desired);
    const actual = await readFixtureFile(this.root, entry.path);
    if (!equal(actual.fact, original)) return changed();
    const freshParent = await inspectPath(directory, true);
    const current = await inspectPath(target, false);
    if (!freshParent || !current || !sameStamp(parent, freshParent) || !sameStamp(current, actual.stat)) return changed();
    await fs.unlink(target);
    await this.checkLease();
    await this.files.read(slot, desired);
    const linkParent = await inspectPath(directory, true);
    if (!linkParent || !boundDirectory(linkParent, entry.parent)) return changed();
    await fs.link(source, target);
    await this.checkLease();
    await verifyPair(source, target, desired);
    await fs.unlink(source);
    const published = await readFixtureFile(this.root, entry.path);
    if (!imageMatches(published.fact, desired)) return uncertain();
    await this.files.flushDirectory(directory, freshParent);
    await this.files.flushDirectory(stagePath(this.root), this.files.stageStat);
  }

  async cleanup(expected: ReadonlyMap<string, Image>, verifyTerminal: () => Promise<void>) {
    await this.files.cleanup(expected, this.checkLease, verifyTerminal);
    await migrationLease.stageRemoved(this.root, this.lock);
    await migrationLease.release(this.root, this.lock);
  }
}

async function verifyPair(source: string, target: string, expected: Image) {
  const a = await inspectPath(source, false, 2n);
  const b = await inspectPath(target, false, 2n);
  if (!a || !b || !sameStamp(a, b)) return uncertain();
  const pair = [...expected.stamp];
  pair[3] = '2';
  if (!equal(publishedStamp(stamp(a)), publishedStamp(pair))) return uncertain();
}

async function stage(op: FixtureTransaction, reviewed: Awaited<ReturnType<typeof preview>>, review: UpgradeReview) {
  const {observed, candidate} = reviewed;
  await op.files.prepare(op.checkLease);
  const entries = [];
  for (const [index, path] of FIXTURE_TARGETS.entries()) {
    const original = observed.files.get(path)!;
    const bytes = Buffer.from(candidate.documents.find(doc => doc.path === path)!.yaml);
    const mode = Number(original.stat.mode & 0o777n);
    if ((original.stat.mode & 0o7000n) !== 0n) return uncertain();
    await op.checkLease();
    entries.push({path, parent: stamp(observed.directories.get(posix.dirname(path))!), original: original.fact,
      backup: await op.files.create(frame('backup', index), original.bytes),
      candidate: await op.files.create(frame('candidate', index), bytes),
      publish: await op.files.create(frame('publish', index), bytes, mode),
      restore: await op.files.create(frame('restore', index), original.bytes, mode)});
  }
  const lease = migrationLease.witness(op.root, op.lock);
  const progress = {transaction: lease.transaction, review: review.fingerprint, semantic: candidate.semanticHash};
  await op.checkLease();
  const journal: MigrationJournal = {
    version: 1, kind: 'data-migration', fixture: fixtureContract.id, ...progress,
    root: stamp(observed.anchors.root), harness: stamp(observed.anchors.harness), stage: stamp(op.files.stageStat),
    lock: image(lease.stat, lease.bytes), lockWitness: await op.files.create(LEASE_WITNESS, lease.bytes),
    registry: fixtureContract.registry, bindings: fixtureContract.bindings, route: routeIdentity, profile: observed.profile,
    package: observed.package, unchanged: observed.unchanged, reasonHash: hashBytes(Buffer.from(review.reason)),
    applying: await op.files.create(applyingSource, progressBytes('applying', progress)),
    committed: await op.files.create(committedSource, progressBytes('committed', progress)), entries,
  };
  const raw = Buffer.from(serializeYaml(journal));
  parseMigrationJournal(raw);
  await op.checkLease();
  await op.files.create(JOURNAL, raw);
}

type State = 'original' | 'published' | 'restored';

async function snapshot(files: UpgradeFiles, observation: FixtureObservation, rollingBack?: Image) {
  const raw = await files.read(JOURNAL);
  const journal = parseMigrationJournal(raw.bytes);
  const slots = new Map<string, Image>([[JOURNAL, raw.fact]]);
  if (!boundDirectory(files.rootStat, journal.root) || !boundDirectory(files.harnessStat, journal.harness) ||
      !boundDirectory(files.stageStat, journal.stage) || journal.unchanged !== observation.unchanged ||
      journal.package !== observation.package || journal.profile !== observation.profile) return changed();

  const witness = await files.read(LEASE_WITNESS, journal.lockWitness);
  const lease = validateSyncLock(parseYaml(decodeUtf8(witness.bytes)));
  if (lease.transaction_id !== journal.transaction || lease.root_identity.dev !== journal.root[0] ||
      lease.root_identity.ino !== journal.root[1]) return uncertain();
  slots.set(LEASE_WITNESS, witness.fact);
  const names = await files.names();
  const applying = names.has(progressFile('applying'));
  const committed = names.has(progressFile('committed'));
  if (committed && (!applying || rollingBack)) return uncertain();
  for (const [phase, present, source] of [['applying', applying, applyingSource], ['committed', committed, committedSource]] as const) {
    const name = present ? progressFile(phase) : source;
    const verified = await files.read(name);
    if (!verified.bytes.equals(progressBytes(phase, journal)) ||
        !(present ? imageMatches(verified.fact, journal[phase]) : equal(verified.fact, journal[phase]))) return uncertain();
    slots.set(name, verified.fact);
  }
  if (rollingBack) {
    const name = progressFile('rolling-back');
    slots.set(name, (await files.read(name, rollingBack)).fact);
  }
  const states: State[] = [];
  const originals: Record<string, ReturnType<typeof parseYaml>> = {};
  const candidates: Record<string, ReturnType<typeof parseYaml>> = {};
  for (const [index, entry] of journal.entries.entries()) {
    const parent = observation.directories.get(posix.dirname(entry.path))!;
    if (!boundDirectory(parent, entry.parent)) return changed();
    const {fact} = observation.files.get(entry.path)!;
    const state = equal(fact, entry.original) ? 'original' :
      applying && imageMatches(fact, entry.publish) ? 'published' :
      rollingBack && imageMatches(fact, entry.restore) ? 'restored' : null;
    if (!state || committed && state !== 'published' ||
        !rollingBack && state === 'published' && states.includes('original')) return uncertain();
    states.push(state);
    for (const kind of SLOT_KINDS) {
      if (kind === 'publish' && state !== 'original' || kind === 'restore' && state === 'restored') continue;
      const name = frame(kind, index);
      const staged = await files.read(name, entry[kind]);
      slots.set(name, staged.fact);
      if (kind === 'backup') originals[entry.path] = parseYaml(decodeUtf8(staged.bytes));
      if (kind === 'candidate') candidates[entry.path] = parseYaml(decodeUtf8(staged.bytes));
    }
  }
  if (!equal([...slots.keys()].sort(), [...names].sort())) return uncertain();
  const proof = fixtureCandidates(originals);
  if (proof.semanticHash !== journal.semantic || fixtureCandidateMeaning(candidates) !== journal.semantic ||
      proof.documents.some(doc => journal.entries.find(row => row.path === doc.path)?.candidate.hash !== doc.hash)) return uncertain();
  if (committed && fixtureCandidateMeaning(fixtureDataset(observation)) !== journal.semantic) return uncertain();
  return {journal, slots, states, committed, applying, observation, hash: raw.fact.hash};
}

function outcome(value: Awaited<ReturnType<typeof snapshot>>, status: 'committed' | 'rolled_back' | 'finished') {
  return {outcome: status, transaction: value.journal.transaction, journalHash: value.hash,
    semanticHash: value.journal.semantic, unchangedHash: value.journal.unchanged, datasetValidationPerformed: true,
    entries: value.journal.entries.map(({path, original, backup, candidate}) =>
      ({path, originalHash: original.hash, backupHash: backup.hash, candidateHash: candidate.hash}))};
}

function sameJournal(first: Awaited<ReturnType<typeof snapshot>>, second: Awaited<ReturnType<typeof snapshot>>): boolean {
  return equal(first.slots.get(JOURNAL), second.slots.get(JOURNAL));
}

async function terminal(op: FixtureTransaction, prior: Awaited<ReturnType<typeof snapshot>>, action: UpgradeRecoveryAction) {
  const now = await op.observe();
  if (now.unchanged !== prior.journal.unchanged || now.package !== prior.journal.package) return changed();
  for (const entry of prior.journal.entries) {
    const current = now.files.get(entry.path)!.fact;
    if (action === 'finish' ? !imageMatches(current, entry.publish) :
      !(equal(current, entry.original) || imageMatches(current, entry.restore))) return changed();
  }
  const values = fixtureDataset(now);
  const semantic = action === 'finish' ? fixtureCandidateMeaning(values) : fixtureCandidates(values).semanticHash;
  if (semantic !== prior.journal.semantic) return uncertain();
}

export async function applyMigrationFixture(rootInput: string, input: UpgradeReview) {
  const review = readReview(input);
  const root = await assertFixtureRoot(rootInput);
  const before = await preview(root);
  if (review.fingerprint !== before.fingerprint) return refuseMigration('MIGRATION_REVIEW_MISMATCH');
  const lock = await migrationLease.acquire(root);
  let markerCreated = false;
  try {
    const fresh = await preview(root, lock);
    if (!sameFixture(before.observed, fresh.observed) || !equal(before.report, fresh.report)) return changed();
    await migrationLease.observe(root, lock)();
    await fs.mkdir(stagePath(root), {mode: 0o700});
    markerCreated = true;
    const selected = await probeUpgradeStage(root);
    if (!selected.stage || !selected.harness || selected.stage.dev !== selected.harness.dev ||
        !boundDirectory(selected.root, stamp(fresh.observed.anchors.root)) ||
        !boundDirectory(selected.harness, stamp(fresh.observed.anchors.harness))) return changed();
    await migrationLease.bind(root, lock, selected.stage);
    const op = new FixtureTransaction(root, lock, new UpgradeFiles(root, selected.root, selected.harness, selected.stage));
    await stage(op, fresh, review);
    const prepared = await snapshot(op.files, await op.observe());
    if (prepared.applying || prepared.states.some(state => state !== 'original') ||
        !sameFixture(fresh.observed, prepared.observation)) return changed();
    const journalFile = prepared.slots.get(JOURNAL)!;
    const applying = await op.publishProgress(applyingSource, 'applying', prepared.journal.applying, journalFile);
    for (const [index, entry] of prepared.journal.entries.entries()) {
      const current = await snapshot(op.files, await op.observe());
      if (!sameJournal(current, prepared) || !equal(current.slots.get(progressFile('applying')), applying) ||
          current.committed || current.states[index] !== 'original') return changed();
      await op.replace(entry, entry.original, entry.publish, index,
        current.observation.directories.get(posix.dirname(entry.path))!, 'publish');
    }
    const candidate = await snapshot(op.files, await op.observe());
    if (!sameJournal(candidate, prepared) || !equal(candidate.slots.get(progressFile('applying')), applying) ||
        candidate.states.some(state => state !== 'published')) return uncertain();
    await terminal(op, candidate, 'finish');
    const committed = await op.publishProgress(committedSource, 'committed', candidate.journal.committed, journalFile);
    const final = await snapshot(op.files, await op.observe());
    if (!final.committed || !sameJournal(final, prepared) || !equal(final.slots.get(progressFile('applying')), applying) ||
        !equal(final.slots.get(progressFile('committed')), committed)) return uncertain();
    await op.cleanup(final.slots, () => terminal(op, final, 'finish'));
    return outcome(final, 'committed');
  } catch (error) {
    if (markerCreated) {
      migrationLease.abandon(root, lock);
      return uncertain();
    }
    try { await migrationLease.release(root, lock); }
    catch { migrationLease.abandon(root, lock); return uncertain(); }
    throw error;
  }
}

function recoveryFingerprint(value: Awaited<ReturnType<typeof snapshot>>) {
  const stage = value.observation.anchors.stage ?? uncertain();
  return definitionHash('harness-migration-fixture-recovery-v1', [value.observation.root.canonical, stamp(stage),
    value.hash, value.states, value.observation.beforeWriteFacts, [...value.slots].sort()]);
}

async function inspectRecovery(root: ProjectRoot) {
  const selected = await probeUpgradeStage(root);
  if (!selected.stage || !selected.harness) return refuseMigration('MIGRATION_STAGE_MISSING');
  const files = new UpgradeFiles(root, selected.root, selected.harness, selected.stage);
  // Kind discrimination precedes admission. No recovery token exists at this point.
  const journal = await files.read(JOURNAL);
  if (journal.bytes.length > MIGRATION_JOURNAL_LIMIT) return uncertain();
  const parsed = parseMigrationJournal(journal.bytes);
  if (!boundDirectory(selected.root, parsed.root) || !boundDirectory(selected.harness, parsed.harness) ||
      !boundDirectory(selected.stage, parsed.stage)) return changed();
  if (hasLocalSyncOwner(root)) return refuseMigration('SYNC_LOCKED');
  const primary = await inspectPath(join(root.canonical, LOCK), false);
  if (primary) {
    const observed = await files.readPrimaryLock();
    const witness = await files.read(LEASE_WITNESS, parsed.lockWitness);
    if (!sameStamp(primary, observed.stat) || !equal(observed.fact, parsed.lock) || !witness.bytes.equals(observed.bytes)) {
      return refuseMigration('MIGRATION_LOCK_UNPROVED');
    }
    return refuseMigration('MIGRATION_OFFLINE_LEASE_RESOLUTION_REQUIRED');
  }
  const value = await snapshot(files, await observeFixture(root, {stage: selected.stage}));
  const after = await probeUpgradeStage(root);
  if (!after.stage || !after.harness || !sameStamp(after.stage, selected.stage) ||
      !sameStamp(after.root, selected.root) || !sameStamp(after.harness, selected.harness) ||
      hasLocalSyncOwner(root) || !equal(value.slots.get(JOURNAL), journal.fact)) return changed();
  const action: UpgradeRecoveryAction = value.committed ? 'finish' : 'rollback';
  return {files, value, action, fingerprint: recoveryFingerprint(value)};
}

export async function inspectMigrationRecoveryFixture(input: string) {
  try {
    const current = await inspectRecovery(await assertFixtureRoot(input));
    return {status: current.action === 'rollback' ? 'rollback_available' : 'committed_cleanup_available',
      actions: [current.action], reviewFingerprint: current.fingerprint, transaction: current.value.journal.transaction,
      diagnostics: [], journalHash: current.value.hash, entries: current.value.journal.entries.map((entry, index) => ({
        path: entry.path, state: current.value.states[index], originalHash: entry.original.hash,
        candidateHash: entry.candidate.hash, backupHash: entry.backup.hash,
      })), confirmQuiescentRequired: true};
  } catch (error) {
    return {status: 'blocked', actions: [], reviewFingerprint: null, entries: [], confirmQuiescentRequired: true,
      diagnostics: [{code: error instanceof InfrastructureError ? error.code : 'MIGRATION_RECOVERY_REQUIRED'}]};
  }
}

const admissions = new WeakMap<object, {root: ProjectRoot; fingerprint: string; action: UpgradeRecoveryAction}>();

/** Only this module creates a token. Sync consumes it before admitting the shared primary lease. */
export async function readMigrationRecoveryAdmission(token: object) {
  const request = admissions.get(token) ?? refuseMigration('INVALID_MIGRATION_RECOVERY_ADMISSION');
  admissions.delete(token);
  const fresh = await inspectRecovery(request.root);
  if (fresh.action !== request.action || fresh.fingerprint !== request.fingerprint) return changed();
  return {root: request.root, rootStat: fresh.files.rootStat, harnessStat: fresh.files.harnessStat,
    stage: fresh.files.stageStat, stateHash: null};
}

export async function recoverMigrationFixture(input: string, review: UpgradeRecoveryDecision) {
  const decision = readReview(review, true);
  const root = await assertFixtureRoot(input);
  const offline = await inspectRecovery(root);
  if (offline.action !== decision.action || offline.fingerprint !== decision.fingerprint) {
    return refuseMigration('MIGRATION_RECOVERY_REVIEW_MISMATCH');
  }
  const token = Object.freeze({});
  admissions.set(token, {root, action: decision.action, fingerprint: decision.fingerprint});
  const lock = await migrationLease.recover(token);
  const op = new FixtureTransaction(root, lock, offline.files);
  try {
    let value = await snapshot(op.files, await op.observe());
    if (recoveryFingerprint(value) !== decision.fingerprint) return changed();
    if (decision.action === 'rollback') {
      await op.checkLease();
      const marker = await op.files.create(progressFile('rolling-back'), Buffer.from(definitionHash(
        'harness-migration-rollback-v1', [value.hash, decision.fingerprint, hashBytes(Buffer.from(decision.reason)),
          migrationLease.witness(root, lock).transaction]) + '\n'));
      for (let index = value.journal.entries.length - 1; index >= 0; index--) {
        value = await snapshot(op.files, await op.observe(), marker);
        if (!sameJournal(value, offline.value) ||
            !equal(value.slots.get(progressFile('applying')), offline.value.slots.get(progressFile('applying')))) return changed();
        if (value.states[index] !== 'published') continue;
        const entry = value.journal.entries[index];
        await op.replace(entry, value.observation.files.get(entry.path)!.fact, entry.restore, index,
          value.observation.directories.get(posix.dirname(entry.path))!, 'restore');
      }
      value = await snapshot(op.files, await op.observe(), marker);
      if (!sameJournal(value, offline.value) ||
          !equal(value.slots.get(progressFile('applying')), offline.value.slots.get(progressFile('applying'))) ||
          value.states.some(state => state === 'published')) return uncertain();
    }
    await terminal(op, value, decision.action);
    await op.cleanup(value.slots, () => terminal(op, value, decision.action));
    return outcome(value, decision.action === 'finish' ? 'finished' : 'rolled_back');
  } catch {
    migrationLease.abandon(root, lock);
    return uncertain();
  }
}
