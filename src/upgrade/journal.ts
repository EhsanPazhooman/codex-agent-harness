import type { BigIntStats } from 'node:fs';
import { InfrastructureError } from '../infrastructure/errors';
import { hashBytes } from '../infrastructure/hashing';
import { parseYaml, serializeYaml } from '../infrastructure/yaml';
import { CATALOG, MANIFEST_PATH } from '../installer/catalog';
import { parseManifest, serializeManifest } from '../installer/manifest';
import { decodeUtf8 } from '../installer/observation';
import { schemaRegistry } from '../validation/registry';
import { assessCompatibility, type CompatibilityRegistry } from './compatibility';

export const JOURNAL = 'recovery-plan.yaml';
export const LEASE_WITNESS = 'original-lease.bin';
export const PROGRESS = ['applying', 'rolling-back', 'committed', 'rolled-back'] as const;
export const SLOT_KINDS = ['backup', 'candidate', 'publish', 'restore'] as const;
export const MAX_PAYLOAD = 16 * 1024 * 1024;
export const frame = (kind: typeof SLOT_KINDS[number], index: number) => kind + '-' + index + '.bin';

export interface Image {
  readonly hash: string;
  readonly size: number;
  readonly stamp: readonly string[];
}
export interface Entry {
  readonly path: string;
  readonly original: Image;
  readonly backup: Image;
  readonly candidate: Image;
  readonly publish: Image;
  readonly restore: Image;
}
export interface Journal {
  readonly version: 1;
  readonly kind: 'core-upgrade';
  readonly transaction: string;
  readonly lockHash: string;
  readonly lock: readonly string[];
  readonly lockWitness: Image;
  readonly root: readonly string[];
  readonly harness: readonly string[];
  readonly stage: readonly string[];
  readonly source: string;
  readonly target: string;
  readonly manifestSchema: 1;
  readonly registry: string;
  readonly edge: string;
  readonly review: string;
  readonly reasonHash: string;
  readonly stateHash: string | null;
  readonly unchanged: string;
  readonly package: string;
  readonly entries: readonly Entry[];
}

export class UpgradeRefusal extends InfrastructureError {
  readonly codes: readonly string[];
  constructor(...codes: string[]) {
    super(codes[0], 'Core upgrade or recovery refused. Inspect diagnostics before retrying.');
    this.codes = Object.freeze(codes);
  }
}

export function fail(...codes: string[]): never {
  throw new UpgradeRefusal(...codes);
}

export const stamp = (s: BigIntStats): readonly string[] =>
  [s.dev, s.ino, s.mode, s.nlink, s.size, s.birthtimeNs, s.mtimeNs, s.ctimeNs].map(String);
export const stableIdentity = (s: readonly string[]) => [s[0], s[1], s[2], s[5]];
export const equal = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
export const image = (s: BigIntStats, bytes: Buffer): Image => ({hash: hashBytes(bytes), size: bytes.length, stamp: stamp(s)});
export const sameBytes = (a: Image, b: Image) => a.hash === b.hash && a.size === b.size;
export const publishedStamp = (s: readonly string[]) => s.slice(0, 7);
export const filePaths = CATALOG.filter(row => row.group === 'core' && row.owner === 'framework').map(row => row.path);

function validImage(value: Image): boolean {
  const [dev, ino, mode, nlink, size] = value.stamp.map(BigInt);
  return dev >= 0n && ino > 0n && (mode & 0o170000n) === 0o100000n && nlink === 1n && size === BigInt(value.size);
}

export function parseJournal(bytes: Buffer): Journal {
  const code = 'UPGRADE_JOURNAL_INVALID';
  if (bytes.length > 64 * 1024) return fail(code);
  let doc;
  try { doc = parseYaml(decodeUtf8(bytes)); } catch { return fail(code); }
  if (doc && typeof doc === 'object' && !Array.isArray(doc) && doc.kind === 'data-migration') {
    return fail('DATA_MIGRATION_RECOVERY_UNAVAILABLE');
  }
  if (!schemaRegistry().validateSchemaOnly('upgrade-recovery-plan', doc)) return fail(code);
  const journal = doc as unknown as Journal;
  if (serializeYaml(journal) !== decodeUtf8(bytes)) return fail(code);
  const paths = journal.entries.map(entry => entry.path);
  if (paths.at(-1) !== MANIFEST_PATH ||
      !equal(paths.slice(0, -1), filePaths.filter(path => paths.includes(path)))) return fail(code);
  const identities = new Set<string>();
  const [dev, ino, mode, nlink, size] = journal.lock.map(BigInt);
  if (!validImage(journal.lockWitness) || journal.lockWitness.size > 16 * 1024 ||
      journal.lockHash !== journal.lockWitness.hash || dev < 0n || ino <= 0n || nlink !== 1n ||
      (mode & 0o170000n) !== 0o100000n || size !== BigInt(journal.lockWitness.size) ||
      journal.lock[0] !== journal.stage[0] || journal.lockWitness.stamp[0] !== journal.stage[0]) return fail(code);
  identities.add(journal.lock.slice(0, 2).join(':'));
  const witnessIdentity = journal.lockWitness.stamp.slice(0, 2).join(':');
  if (identities.has(witnessIdentity)) return fail(code);
  identities.add(witnessIdentity);
  let payload = 0;
  for (const entry of journal.entries) {
    if (entry.original.hash === entry.candidate.hash || !sameBytes(entry.original, entry.backup) ||
        !sameBytes(entry.original, entry.restore) || !sameBytes(entry.candidate, entry.publish)) return fail(code);
    for (const slot of [entry.original, ...SLOT_KINDS.map(kind => entry[kind])]) {
      if (!validImage(slot) || slot.stamp[0] !== journal.stage[0]) return fail(code);
      const key = slot.stamp.slice(0, 2).join(':');
      if (identities.has(key)) return fail(code);
      identities.add(key);
    }
    payload += entry.original.size + entry.candidate.size;
  }
  if (payload > MAX_PAYLOAD) return fail(code);
  return journal;
}

/** Rebuild the exact allowed ownership/version change from the original manifest and replacement hashes. */
export function validateTransition(journal: Journal, original: Buffer, candidate: Buffer, registry: CompatibilityRegistry): void {
  const {source, target, manifestSchema, entries} = journal;
  const edge = assessCompatibility(registry, source, target, manifestSchema);
  if (registry.identity !== journal.registry || edge.code !== 'SUPPORTED_RESOURCE_TRANSITION' ||
      edge.edge?.id !== journal.edge) return fail('UPGRADE_CONTRACT_CHANGED');
  const before = parseManifest(original);
  const after = parseManifest(candidate);
  if (before.framework_version !== source || after.framework_version !== target ||
      before.schema_version !== manifestSchema || after.schema_version !== manifestSchema) return fail('UPGRADE_MANIFEST_INVALID');
  for (const entry of entries.slice(0, -1)) {
    const record = before.files.find(item => item.path === entry.path);
    if (record?.owner !== 'framework' || record.installed_hash !== entry.original.hash) return fail('UPGRADE_MANIFEST_INVALID');
  }
  const files = before.files.map(record => {
    const entry = entries.slice(0, -1).find(item => item.path === record.path);
    return entry ? {...record, installed_hash: entry.candidate.hash} : record;
  });
  if (!candidate.equals(Buffer.from(serializeManifest({schema_version: 1, framework_version: target, files})))) {
    return fail('UPGRADE_MANIFEST_INVALID');
  }
}
