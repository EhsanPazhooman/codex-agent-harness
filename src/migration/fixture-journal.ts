import { hashBytes } from '../infrastructure/hashing';
import { parseYaml, serializeYaml } from '../infrastructure/yaml';
import { decodeUtf8 } from '../installer/observation';
import { equal, sameBytes, SLOT_KINDS, type Entry, type Image } from '../upgrade/journal';
import { schemaRegistry } from '../validation/registry';
import { refuseMigration } from './execution';
import { fixtureContract, FIXTURE_TARGETS } from './fixture-contract';
import { definitionHash } from './registry';

export const MIGRATION_JOURNAL_LIMIT = 32 * 1024;
export const routeIdentity = definitionHash('harness-migration-fixture-route-v1', fixtureContract.routes);
export interface FixtureEntry extends Entry {readonly parent: readonly string[]}
export interface MigrationJournal {
  readonly version: 1;
  readonly kind: 'data-migration';
  readonly fixture: string;
  readonly transaction: string;
  readonly root: readonly string[];
  readonly harness: readonly string[];
  readonly stage: readonly string[];
  readonly lock: Image;
  readonly lockWitness: Image;
  readonly registry: string;
  readonly bindings: string;
  readonly route: string;
  readonly profile: string;
  readonly package: string;
  readonly unchanged: string;
  readonly review: string;
  readonly reasonHash: string;
  readonly semantic: string;
  readonly applying: Image;
  readonly committed: Image;
  readonly entries: readonly FixtureEntry[];
}

const invalid = () => refuseMigration('MIGRATION_JOURNAL_INVALID');
type Progress = 'applying' | 'committed';
export function progressBytes(phase: Progress, journal: Pick<MigrationJournal, 'transaction' | 'review' | 'semantic'>) {
  return Buffer.from(definitionHash('harness-migration-progress-v1', [phase, journal.transaction, journal.review, journal.semantic]) + '\n');
}

export function parseMigrationJournal(bytes: Buffer): MigrationJournal {
  if (bytes.length > MIGRATION_JOURNAL_LIMIT) return invalid();
  const text = decodeUtf8(bytes);
  const value = parseYaml(text);
  if (value && typeof value === 'object' && !Array.isArray(value) && value.kind === 'core-upgrade') {
    return refuseMigration('MIGRATION_WRONG_JOURNAL_KIND');
  }
  if (!schemaRegistry().validateSchemaOnly('migration-recovery-plan', value) || serializeYaml(value) !== text) return invalid();
  const journal = value as unknown as MigrationJournal;
  if (journal.registry !== fixtureContract.registry || journal.bindings !== fixtureContract.bindings ||
      journal.route !== routeIdentity || !equal(journal.entries.map(entry => entry.path), FIXTURE_TARGETS)) return invalid();
  const seen = new Set<string>();
  const device = journal.stage[0];
  const images = [journal.lock, journal.lockWitness, journal.applying, journal.committed];
  const directories = [journal.root, journal.harness, journal.stage, ...journal.entries.map(entry => entry.parent)];
  for (const dir of directories) {
    const [dev, ino, mode] = dir.map(BigInt);
    if (dev < 0n || ino <= 0n || (mode & 0o170000n) !== 0o40000n || dir[0] !== device) return invalid();
    const key = dir.slice(0, 2).join(':');
    if (seen.has(key)) return invalid();
    seen.add(key);
  }
  if (!sameBytes(journal.lock, journal.lockWitness) || journal.lock.size > 16 * 1024 ||
    (['applying', 'committed'] as const).some(phase => journal[phase].hash !== hashBytes(progressBytes(phase, journal)))) return invalid();
  for (const entry of journal.entries) {
    if (entry.original.hash === entry.candidate.hash || !sameBytes(entry.original, entry.backup) ||
        !sameBytes(entry.original, entry.restore) || !sameBytes(entry.candidate, entry.publish) ||
        entry.original.stamp[2] !== entry.restore.stamp[2] || entry.original.stamp[2] !== entry.publish.stamp[2]) return invalid();
    images.push(entry.original, ...SLOT_KINDS.map(kind => entry[kind]));
  }
  for (const row of images) {
    const [dev, ino, mode, nlink, size] = row.stamp.map(BigInt);
    const key = row.stamp.slice(0, 2).join(':');
    if (seen.has(key) || dev < 0n || ino <= 0n || (mode & 0o170000n) !== 0o100000n ||
        nlink !== 1n || size !== BigInt(row.size) || row.stamp[0] !== device) return invalid();
    seen.add(key);
  }
  return journal;
}
