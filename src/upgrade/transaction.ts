import type { BigIntStats } from 'node:fs';
import { mkdir, realpath } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { hashBytes } from '../infrastructure/hashing';
import { isContained, type ProjectRoot } from '../infrastructure/paths';
import { parseYaml, serializeYaml } from '../infrastructure/yaml';
import { MANIFEST_PATH, PACKAGE_DIRECTORY, pathOrder } from '../installer/catalog';
import { decodeUtf8, ObservationBudget, type InstallerFacts } from '../installer/observation';
import { definitionHash } from '../migration/registry';
import { bindUpgradeStage, readUpgradeLease, upgradeLeaseObserver, validateSyncLock, verifyUpgradeStageRemoved, type SyncLock } from '../sync';
import { sameStamp } from '../sync/observation';
import { HARNESS, LOCK, UPGRADE_STAGING } from '../sync/paths';
import { COMPATIBILITY_REGISTRY, isCompatibilityRegistry, type CompatibilityRegistry } from './compatibility';
import { equal, fail, frame, image, JOURNAL, LEASE_WITNESS, MAX_PAYLOAD, parseJournal, PROGRESS, publishedStamp, SLOT_KINDS, stableIdentity,
  stamp, validateTransition, type Entry, type Image, type Journal } from './journal';
import { observeUpgrade, observeUpgradeFixture, type UpgradeAccess, type UpgradeObservation } from './planner';
import { inspectPath, progressFile, UpgradeFiles } from './transaction-fs';

export interface UpgradeSource {
  readonly registry: CompatibilityRegistry;
  observe(access?: UpgradeAccess, budget?: ObservationBudget): Promise<UpgradeObservation>;
}

export function actualSource(root: string): UpgradeSource {
  return {registry: COMPATIBILITY_REGISTRY, observe: (access, budget) => observeUpgrade(root, access, budget)};
}

export function testSource(root: string, directory: string, registry: CompatibilityRegistry): UpgradeSource {
  if (!isCompatibilityRegistry(registry) || directory === PACKAGE_DIRECTORY) return fail('UNSAFE_PACKAGE_FIXTURE');
  return {registry, observe: async (access, budget) => {
    const temporary = await realpath(tmpdir());
    if (temporary === root || temporary === directory || !isContained(temporary, root) || !isContained(temporary, directory)) {
      return fail('UNSAFE_PACKAGE_FIXTURE');
    }
    return observeUpgradeFixture(root, directory, registry, access, budget);
  }};
}

function sorted<T>(values: ReadonlyMap<string, T>): [string, T][] {
  return [...values].sort(([a], [b]) => pathOrder(a, b));
}

function listings(facts: InstallerFacts, normalize: boolean) {
  return sorted(facts.listings).map(([name, children]) => [
    name, sorted(children).filter(([folded]) =>
      !normalize || name !== HARNESS || (folded !== 'sync-state.lock.yaml' && folded !== 'upgrade-staging')),
  ]);
}

function stamps(facts: InstallerFacts, mutable: ReadonlySet<string>, removed: ReadonlySet<string>) {
  return sorted(facts.stamps).filter(([path]) => !removed.has(path)).map(([path, stat]) =>
    [path, mutable.has(path) ? stableIdentity(stamp(stat)) : stamp(stat)]);
}

export function exactFacts(first?: InstallerFacts, second?: InstallerFacts): boolean {
  const none = new Set<string>();
  return !!first && !!second && equal(stamps(first, none, none), stamps(second, none, none)) &&
    equal(listings(first, false), listings(second, false));
}

function parent(path: string): string {
  return path.slice(0, path.lastIndexOf('/'));
}

function packageBinding(observation: UpgradeObservation): string {
  if (!observation.packageFacts || !observation.packageBytes) return fail('UPGRADE_PACKAGE_CHANGED');
  return definitionHash('harness-upgrade-package-v1', [
    observation.plan.targetVersion, stamps(observation.packageFacts, new Set(), new Set()),
    listings(observation.packageFacts, false), sorted(observation.packageBytes).map(([name, bytes]) => [name, hashBytes(bytes)]),
  ]);
}

function projectBinding(observation: UpgradeObservation, paths: readonly string[]): string {
  const {facts, targetBytes, plan} = observation;
  if (!facts || !targetBytes || plan.state.sync !== 'clear' || plan.state.installerRemnants !== 'absent') {
    return fail('UPGRADE_OBSERVATION_CHANGED');
  }
  const excluded = new Set([LOCK, ...paths]);
  return definitionHash('harness-upgrade-unchanged-v1', [
    stamps(facts, new Set([HARNESS, ...paths.map(parent)]), excluded), listings(facts, true),
    sorted(targetBytes).filter(([name]) => !excluded.has(name)).map(([name, bytes]) => [name, hashBytes(bytes)]),
    plan.state.hash, plan.nativeConfig,
  ]);
}

export function verifyReviewedObservation(before: UpgradeObservation, after: UpgradeObservation): void {
  if (!before.facts || !after.facts || !before.packageFacts || !after.packageFacts ||
      before.root?.canonical !== after.root?.canonical || after.plan.status !== 'review_required') {
    return fail('UPGRADE_OBSERVATION_CHANGED');
  }
  const plan = (value: UpgradeObservation) => ({...value.plan, reviewFingerprint: null});
  const filtered = (value: InstallerFacts) => stamps(value, new Set([HARNESS]), new Set());
  if (!equal(plan(before), plan(after)) || !equal(filtered(before.facts), filtered(after.facts)) ||
      !equal(listings(before.facts, false), listings(after.facts, true)) ||
      !equal(stamps(before.packageFacts, new Set(), new Set()), stamps(after.packageFacts, new Set(), new Set())) ||
      !equal(listings(before.packageFacts, false), listings(after.packageFacts, false)) ||
      !before.originalManifest?.equals(after.originalManifest!) ||
      before.candidates.size !== after.candidates.size ||
      [...before.candidates].some(([name, bytes]) => !after.candidates.get(name)?.equals(bytes))) {
    return fail('UPGRADE_OBSERVATION_CHANGED');
  }
  const lockNames = after.facts.listings.get(HARNESS);
  if (lockNames?.get('sync-state.lock.yaml') !== 'sync-state.lock.yaml' || lockNames.has('upgrade-staging')) {
    return fail('UPGRADE_OBSERVATION_CHANGED');
  }
}

export interface JournalSnapshot {
  readonly journal: Journal;
  readonly hash: string;
  readonly slots: ReadonlyMap<string, Image>;
  readonly current: readonly Image[];
  readonly parents: ReadonlyMap<string, BigIntStats>;
  readonly states: readonly ('original' | 'published' | 'restored')[];
  readonly action: 'rollback' | 'finish';
  readonly phase: typeof PROGRESS[number] | 'prepared';
}

function checkInstallation(journal: Journal, observation: UpgradeObservation,
  original: Buffer, candidate: Buffer, source: UpgradeSource): void {
  validateTransition(journal, original, candidate, source.registry);
  if (journal.target !== observation.plan.targetVersion || journal.stateHash !== observation.plan.state.hash ||
      journal.package !== packageBinding(observation) ||
      journal.unchanged !== projectBinding(observation, journal.entries.map(entry => entry.path))) {
    return fail('UPGRADE_OBSERVATION_CHANGED');
  }
  // Bind all six shipped Core assets against the exact candidate manifest, including kept assets.
  const {parseManifest}: typeof import('../installer/manifest') = require('../installer/manifest');
  const manifest = parseManifest(candidate);
  for (const [name, bytes] of observation.packageBytes ?? []) {
    if (manifest.files.find(entry => entry.path === name)?.owner !== 'framework') continue;
    if (manifest.files.find(entry => entry.path === name)?.installed_hash !== hashBytes(bytes)) {
      return fail('UPGRADE_PACKAGE_CHANGED');
    }
  }
}

export async function inspectJournal(files: UpgradeFiles, observation: UpgradeObservation,
  source: UpgradeSource): Promise<JournalSnapshot> {
  await files.guard();
  const names = await files.names();
  if (!names.has(JOURNAL)) return fail('UPGRADE_JOURNAL_UNAVAILABLE');
  const raw = await files.read(JOURNAL);
  const journal = parseJournal(raw.bytes);
  if (![[files.rootStat, journal.root], [files.harnessStat, journal.harness], [files.stageStat, journal.stage]]
    .every(([actual, expected]) => equal(stableIdentity(stamp(actual as BigIntStats)), stableIdentity(expected as readonly string[])))) {
    return fail('UPGRADE_IDENTITY_CHANGED');
  }
  const slots = new Map<string, Image>([[JOURNAL, raw.fact]]);
  const witness = await files.read(LEASE_WITNESS, journal.lockWitness);
  const originalOwner = validateSyncLock(parseYaml(decodeUtf8(witness.bytes)));
  if (originalOwner.transaction_id !== journal.transaction || originalOwner.root_identity.dev !== String(files.rootStat.dev) ||
      originalOwner.root_identity.ino !== String(files.rootStat.ino)) return fail('UPGRADE_LOCK_UNPROVED');
  slots.set(LEASE_WITNESS, witness.fact);
  const phases = new Set<typeof PROGRESS[number]>();
  const marker = Buffer.from(raw.fact.hash + '\n');
  for (const phase of PROGRESS) {
    const name = progressFile(phase);
    if (!names.has(name)) continue;
    const proof = await files.read(name);
    if (!proof.bytes.equals(marker)) return fail('UPGRADE_PROGRESS_INVALID');
    phases.add(phase);
    slots.set(name, proof.fact);
  }
  if ((phases.has('committed') && phases.has('rolling-back')) ||
      (phases.has('committed') && !phases.has('applying')) ||
      (phases.has('rolled-back') && !phases.has('rolling-back'))) return fail('UPGRADE_PROGRESS_INVALID');
  const phase = [...phases].at(-1) ?? 'prepared';
  const facts = observation.facts;
  const original = observation.targetBytes;
  if (!facts || !original) return fail('UPGRADE_OBSERVATION_CHANGED');
  const current: Image[] = [];
  const states: JournalSnapshot['states'][number][] = [];
  const parents = new Map<string, BigIntStats>();
  let originalManifest: Buffer | undefined;
  let candidateManifest: Buffer | undefined;
  for (const [index, entry] of journal.entries.entries()) {
    const originalBytes = original.get(entry.path);
    const stat = facts.stamps.get(entry.path);
    const directory = facts.stamps.get(parent(entry.path));
    if (!stat || !originalBytes || !directory || directory.dev !== files.stageStat.dev) {
      return fail('UPGRADE_TARGET_UNPROVED');
    }
    const identity = image(stat, originalBytes);
    const matches = (entryImage: Image) => identity.hash === entryImage.hash &&
      equal(publishedStamp(identity.stamp), publishedStamp(entryImage.stamp));
    const state = equal(identity, entry.original) ? 'original' :
      matches(entry.publish) ? 'published' : matches(entry.restore) ? 'restored' : null;
    if (!state || (state === 'published' && !phases.has('applying')) ||
        (state === 'restored' && !phases.has('rolling-back'))) return fail('UPGRADE_TARGET_UNPROVED');
    states.push(state);
    current.push(identity);
    parents.set(parent(entry.path), directory);
    for (const kind of SLOT_KINDS) {
      const name = frame(kind, index);
      const consumed = (kind === 'publish' && state !== 'original') || (kind === 'restore' && state === 'restored');
      if (consumed) {
        if (names.has(name)) return fail('UPGRADE_STAGE_CONTENTS');
        continue;
      }
      const slot = await files.read(name, entry[kind]);
      slots.set(name, slot.fact);
      if (entry.path === MANIFEST_PATH && kind === 'backup') originalManifest = slot.bytes;
      if (entry.path === MANIFEST_PATH && kind === 'candidate') candidateManifest = slot.bytes;
    }
  }
  if (!equal([...names].sort(), [...slots.keys()].sort())) return fail('UPGRADE_STAGE_CONTENTS');
  if (!originalManifest || !candidateManifest) return fail('UPGRADE_MANIFEST_INVALID');
  await checkInstallation(journal, observation, originalManifest, candidateManifest, source);
  const committed = states.at(-1) === 'published';
  const order = states.map(state => state === 'published' ? 'P' : state === 'restored' ? 'R' : 'O').join('');
  if ((committed && (states.some(state => state !== 'published') || phases.has('rolling-back'))) ||
      (!committed && phases.has('committed')) ||
      (phases.has('rolled-back') && states.includes('published')) || states.at(-1) === 'restored' ||
      !/^P*R*O*$/.test(order)) {
    return fail('UPGRADE_PROGRESS_INVALID');
  }
  return {journal, hash: raw.fact.hash, slots, current, parents, states, action: committed ? 'finish' : 'rollback', phase};
}

export class UpgradeTransaction {
  readonly budget = new ObservationBudget(40);
  readonly gate: ReturnType<typeof upgradeLeaseObserver>;
  constructor(readonly root: ProjectRoot, readonly lock: SyncLock, readonly source: UpgradeSource) {
    this.gate = upgradeLeaseObserver(root, lock);
  }

  async stage(observation: UpgradeObservation, review: {fingerprint: string; reason: string}): Promise<UpgradeFiles> {
    const rootStat = observation.facts?.stamps.get('');
    const harness = observation.facts?.stamps.get(HARNESS);
    const entries = [...observation.candidates];
    if (!rootStat || !harness || !observation.facts || !observation.targetBytes ||
        observation.plan.status !== 'review_required' || entries.length > 7 || entries.at(-1)?.[0] !== MANIFEST_PATH) {
      return fail('UPGRADE_OBSERVATION_CHANGED');
    }
    let payload = 0;
    for (const [path, bytes] of entries) {
      const prior = observation.targetBytes.get(path);
      const stat = observation.facts.stamps.get(path);
      const directory = observation.facts.stamps.get(parent(path));
      if (!prior || !stat || !directory || directory.dev !== harness.dev || stat.dev !== harness.dev) {
        return fail('UPGRADE_CROSS_DEVICE_OR_UNPROVED');
      }
      payload += prior.length + bytes.length;
    }
    if (payload > MAX_PAYLOAD) return fail('UPGRADE_IMAGE_LIMIT');
    await this.gate();
    const actualHarness = await inspectPath(join(this.root.canonical, HARNESS), true);
    if (!actualHarness || !sameStamp(harness, actualHarness)) return fail('UPGRADE_OBSERVATION_CHANGED');
    await mkdir(join(this.root.canonical, UPGRADE_STAGING), {mode: 0o700});
    const stage = await inspectPath(join(this.root.canonical, UPGRADE_STAGING), true);
    if (!stage || stage.dev !== harness.dev) return fail('UPGRADE_STAGE_UNVERIFIED');
    await bindUpgradeStage(this.root, this.lock, stage);
    const files = new UpgradeFiles(this.root, rootStat, harness, stage);
    await files.prepare(async () => { await this.gate(); });
    const journalEntries: Entry[] = [];
    for (const [index, [path, candidateBytes]] of entries.entries()) {
      const bytes = observation.targetBytes.get(path)!;
      const stat = observation.facts.stamps.get(path)!;
      await this.gate();
      const backup = await files.create(frame('backup', index), bytes);
      const candidate = await files.create(frame('candidate', index), candidateBytes);
      const mode = Number(stat.mode & 0o777n);
      const publish = await files.create(frame('publish', index), candidateBytes, mode);
      const restore = await files.create(frame('restore', index), bytes, mode);
      journalEntries.push({path, original: image(stat, bytes), backup, candidate, publish, restore});
    }
    const lease = readUpgradeLease(this.root, this.lock);
    const lockWitness = await files.create(LEASE_WITNESS, lease.bytes);
    const plan = observation.plan;
    const journal: Journal = {
      version: 1, kind: 'core-upgrade', transaction: lease.transaction, lockHash: hashBytes(lease.bytes),
      lock: stamp(lease.stat), lockWitness,
      root: stamp(rootStat), harness: stamp(harness), stage: stamp(stage), source: plan.sourceVersion!,
      target: plan.targetVersion!, manifestSchema: 1, registry: plan.registry.identity, edge: plan.compatibility!.edge!.id,
      review: review.fingerprint, reasonHash: hashBytes(Buffer.from(review.reason)), stateHash: plan.state.hash,
      unchanged: projectBinding(observation, entries.map(([path]) => path)), package: packageBinding(observation), entries: journalEntries,
    };
    const raw = Buffer.from(serializeYaml(journal));
    parseJournal(raw);
    validateTransition(journal, observation.originalManifest!, observation.candidates.get(MANIFEST_PATH)!, this.source.registry);
    await this.gate();
    await files.create(JOURNAL, raw);
    return files;
  }

  observe() {
    return this.source.observe({lock: this.lock}, this.budget);
  }

  async inspect(files: UpgradeFiles, expected?: JournalSnapshot): Promise<JournalSnapshot> {
    const snapshot = await inspectJournal(files, await this.observe(), this.source);
    if (expected && snapshot.hash !== expected.hash) return fail('UPGRADE_JOURNAL_CHANGED');
    return snapshot;
  }

  async progress(files: UpgradeFiles, snapshot: JournalSnapshot, phase: typeof PROGRESS[number]): Promise<JournalSnapshot> {
    await this.gate();
    await files.read(JOURNAL, snapshot.slots.get(JOURNAL));
    await files.create(progressFile(phase), Buffer.from(snapshot.hash + '\n'));
    return this.inspect(files, snapshot);
  }

  async replace(files: UpgradeFiles, snapshot: JournalSnapshot, index: number, restoration = false): Promise<JournalSnapshot> {
    const verified = await this.inspect(files, snapshot);
    if (!equal(verified.current, snapshot.current) || !equal([...verified.slots], [...snapshot.slots])) {
      return fail('UPGRADE_OBSERVATION_CHANGED');
    }
    snapshot = verified;
    const entry = snapshot.journal.entries[index];
    const kind = restoration ? 'restore' : 'publish';
    const check = async () => {
      const {stateHash} = await this.gate();
      if (stateHash !== snapshot.journal.stateHash) return fail('UPGRADE_OBSERVATION_CHANGED');
      await files.read(JOURNAL, snapshot.slots.get(JOURNAL));
    };
    await files.replace(entry.path, snapshot.current[index], frame(kind, index), entry[kind],
      snapshot.parents.get(parent(entry.path))!, check);
    return this.inspect(files, snapshot);
  }

  async finish(files: UpgradeFiles, snapshot: JournalSnapshot, action: 'rollback' | 'finish'): Promise<JournalSnapshot> {
    let fresh = await this.inspect(files, snapshot);
    if (fresh.action !== action) return fail('UPGRADE_ACTION_UNAVAILABLE');
    if (action === 'rollback' && fresh.phase !== 'rolled-back') {
      if (fresh.phase !== 'rolling-back') fresh = await this.progress(files, fresh, 'rolling-back');
      for (let index = fresh.states.length - 2; index >= 0; index--) {
        if (fresh.states[index] === 'published') fresh = await this.replace(files, fresh, index, true);
      }
      fresh = await this.progress(files, fresh, 'rolled-back');
    }
    if (action === 'finish' && fresh.phase !== 'committed') fresh = await this.progress(files, fresh, 'committed');
    const verifyTerminal = async (staged: boolean) => {
      const final = await this.observe();
      const entries = fresh.journal.entries;
      if (projectBinding(final, entries.map(entry => entry.path)) !== fresh.journal.unchanged ||
          packageBinding(final) !== fresh.journal.package || final.plan.state.upgradeStaging !== (staged ? 'present' : 'absent') ||
          entries.some((entry, index) => {
            const stat = final.facts?.stamps.get(entry.path);
            const bytes = final.targetBytes?.get(entry.path);
            return !stat || !bytes || !equal(image(stat, bytes), fresh.current[index]);
          })) return fail('UPGRADE_FINAL_VERIFICATION_FAILED');
    };
    try {
      await files.cleanup(fresh.slots, async () => {
        if ((await this.gate()).stateHash !== fresh.journal.stateHash) return fail('UPGRADE_OBSERVATION_CHANGED');
      }, () => verifyTerminal(true));
      await verifyUpgradeStageRemoved(this.root, this.lock);
      await verifyTerminal(false);
    } catch { return fail('UPGRADE_CLEANUP_UNCERTAIN'); }
    return fresh;
  }
}
