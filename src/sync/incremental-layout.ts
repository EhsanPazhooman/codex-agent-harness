import type { BigIntStats } from 'node:fs';
import { InfrastructureError } from '../infrastructure/errors';
import { verifyManagedArtifacts } from './bootstrap-transaction';
import { candidateImageSetLimit } from '../resources/policy';
import { validateSyncState } from './contracts';
import { limit } from './intake';
import { IMAGE_LIMIT, compareText } from './incremental-model';
import { effectiveEntries, type BoundImage, type IncrementalEnvelope } from './incremental-envelope';
import { binding, exactImage } from './journal';
import { localIdentity, uncertain } from './observation';
import { BOOTSTRAP_DIRECTORIES, HARNESS, LOCK, PLAN, REQUIRED_OUTPUTS, SNAPSHOT, STAGING, STATE, recordLeaf } from './paths';
import { INDEX, NEW, NEXT, OLD, PROBE, PROBE_LINK, RECOVERY_LOCK, WITNESS,
  decodeYaml, oldSlot, slot, witnessSlot, type TransactionFiles } from './transaction-fs';

export async function incrementalFramework(fs: TransactionFiles, expected?: BigIntStats, deferSlots = false): Promise<void> {
  await fs.directory('', expected);
  const harness = await fs.directory(HARNESS);
  if ([...harness.keys()].some(name => /^sync-state(?:\.|$)/.test(name) &&
      ![LOCK, STATE, RECOVERY_LOCK].includes(HARNESS + '/' + name))) return uncertain();
  for (const name of [LOCK, RECOVERY_LOCK, INDEX]) await fs.discover(name, name === INDEX ? 'pair' : 'file');
  await fs.discover(STATE, 'pair');
  const staged = await fs.directory(STAGING);
  if ([...staged.values()].some(name => ![PLAN, NEXT, OLD, NEW, WITNESS].includes(STAGING + '/' + name))) return uncertain();
  await fs.discover(PLAN);
  await fs.discover(NEXT, 'pair');
  if (!deferSlots) await incrementalStageDirectories(fs);
}

export async function incrementalStageDirectories(fs: TransactionFiles): Promise<void> {
  for (const directory of [OLD, NEW, WITNESS]) await fs.directory(directory);
  await fs.discover(PROBE, 'pair');
  await fs.discover(PROBE_LINK, 'pair');
}

export async function incrementalTargets(fs: TransactionFiles, envelope?: IncrementalEnvelope): Promise<string[]> {
  const paths = new Set<string>(REQUIRED_OUTPUTS);
  const device = fs.fact('')?.dev ?? uncertain();
  for (const [position, directory] of BOOTSTRAP_DIRECTORIES.entries()) {
    const names = directory === HARNESS ? fs.names(directory) : await fs.directory(directory);
    const stat = fs.fact(directory);
    if (!stat || stat.dev !== device || (envelope && !binding(envelope.scaffold[position], stat))) return uncertain();
    if (directory === HARNESS) continue;
    for (const leaf of names.values()) {
      const path = directory + '/' + leaf;
      if (BOOTSTRAP_DIRECTORIES.includes(path)) continue;
      recordLeaf(path);
      paths.add(path);
    }
  }
  if (envelope) {
    const allowed = new Set(envelope.plan.entries.map(entry => entry.path));
    if ([...paths].some(path => !allowed.has(path))) return uncertain();
    for (const path of allowed) paths.add(path);
  }
  const ordered = [...paths].sort(compareText);
  for (const path of ordered) {
    const stat = await fs.discover(path, envelope ? 'pair' : 'file');
    if (stat && stat.dev !== device) return uncertain();
  }
  const index = fs.fact(INDEX);
  if (index && (index.dev !== device || (!envelope && index.nlink !== 1n))) return uncertain();
  return ordered;
}

export function boundImage(fs: TransactionFiles, path: string, bytes: Buffer | null): BoundImage | null {
  if (!bytes) return null;
  return {identity: localIdentity(fs.fact(path) ?? uncertain()), image: {sha256: fs.budget.hash(bytes), size_bytes: bytes.length}};
}

export async function originalImages(fs: TransactionFiles, paths: readonly string[]) {
  if (paths.includes(SNAPSHOT) && !fs.fact(SNAPSHOT)) {
    throw new InfrastructureError('BOOTSTRAP_REQUIRED', 'An accepted source snapshot is required.');
  }
  const raw = new Map<string, Buffer>();
  const originals = new Map<string, BoundImage>();
  let total = 0;
  for (const path of [...paths, INDEX]) {
    const stat = fs.fact(path);
    if (path === INDEX && !stat) continue;
    if (!stat) return uncertain();
    if (stat.size > BigInt((fs.budget.account.policy.scaled ? candidateImageSetLimit : IMAGE_LIMIT) - total)) return limit('Original managed image bytes.');
    const bytes = await fs.read(path);
    total += bytes.length;
    originals.set(path, boundImage(fs, path, bytes)!);
    if (path !== INDEX) raw.set(path, bytes);
  }
  const model = verifyManagedArtifacts(raw);
  const stateBytes = fs.fact(STATE) ? await fs.read(STATE) : null;
  const state = stateBytes ? validateSyncState(decodeYaml(stateBytes)) : null;
  if (state && (state.phase !== 'completed' || fs.fact(STATE)?.nlink !== 1n)) return uncertain();
  return {raw, originals, model, state, stateBytes, historical: boundImage(fs, STATE, stateBytes)};
}

export async function verifyOriginals(fs: TransactionFiles, originals: ReadonlyMap<string, BoundImage>): Promise<void> {
  await fs.verify();
  for (const [path, bound] of originals) {
    const stat = fs.fact(path);
    if (!stat || stat.nlink !== 1n || !binding(bound.identity, stat)) return uncertain();
    await exactImage(fs, path, bound.image);
  }
  await fs.guard();
}

export async function discoverSlots(fs: TransactionFiles, envelope: IncrementalEnvelope): Promise<void> {
  const entries = effectiveEntries(envelope);
  const expected = [[OLD, oldSlot], [NEW, slot], [WITNESS, witnessSlot]] as const;
  for (const [directory, nameFor] of expected) {
    const names = new Set(entries.map((_, index) => nameFor(index)));
    if (directory === NEW) names.add(PROBE);
    if (directory === WITNESS) names.add(PROBE_LINK);
    for (const name of fs.names(directory).values()) if (!names.has(directory + '/' + name)) return uncertain();
    for (let index = 0; index < entries.length; index++) await fs.discover(nameFor(index), 'pair');
  }
}
