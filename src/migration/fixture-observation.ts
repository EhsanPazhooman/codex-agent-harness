import { constants, type BigIntStats } from 'node:fs';
import * as fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join, posix } from 'node:path';
import { isContained, type ProjectRoot } from '../infrastructure/paths';
import { parseYaml } from '../infrastructure/yaml';
import { inspectPackage } from '../installer/assets';
import { CATALOG, CONFIG_PATH, MANIFEST_PATH, PACKAGE_DIRECTORY } from '../installer/catalog';
import { parseManifest } from '../installer/manifest';
import { decodeUtf8, ObservationBudget, resolveInstallerRoot, type InstallerObserver } from '../installer/observation';
import { hasLocalSyncOwner, inspectUpgradeSync, installerSyncObserver, migrationLease, type SyncLock } from '../sync';
import { probeUpgradeStage, sameStamp } from '../sync/observation';
import { BOOTSTRAP_DIRECTORIES, HARNESS, LOCK, UPGRADE_STAGING } from '../sync/paths';
import { assessCompatibility, COMPATIBILITY_REGISTRY } from '../upgrade/compatibility';
import { equal, image, stableIdentity, stamp, type Image } from '../upgrade/journal';
import { inspectPath } from '../upgrade/transaction-fs';
import { DATA_IMAGE_LIMIT, refuseMigration } from './execution';
import { FIXTURE_ID, FIXTURE_MARKER, FIXTURE_SOURCE, FIXTURE_TARGETS, verifyFixtureSource } from './fixture-contract';
import { definitionHash } from './registry';

const corePaths = CATALOG.filter(row => row.group === 'core').map(row => row.path);
const paths = [...corePaths, MANIFEST_PATH, FIXTURE_MARKER, FIXTURE_SOURCE, ...FIXTURE_TARGETS].sort();
const directories = new Set(['', ...BOOTSTRAP_DIRECTORIES]);
for (const name of paths) {
  for (let parent = posix.dirname(name); parent !== '.'; parent = posix.dirname(parent)) directories.add(parent);
}
const all = [...directories, ...paths].filter(Boolean).sort();
const ordinary = new Set<string>(FIXTURE_TARGETS);
const changedParents = new Set<string>([HARNESS, ...FIXTURE_TARGETS.map(name => posix.dirname(name))]);
const noFollow = process.platform === 'win32' ? 0 : (constants.O_NOFOLLOW ?? 0) | constants.O_NONBLOCK;
const unavailable = () => refuseMigration('MIGRATION_FIXTURE_UNSAFE');
const changed = () => refuseMigration('MIGRATION_OBSERVATION_CHANGED');

export async function assertFixtureRoot(input: string): Promise<ProjectRoot> {
  const root = await resolveInstallerRoot(input);
  const temp = await fs.realpath(tmpdir());
  if (dirname(root.canonical) !== temp || !/^harness-ip17-c-[a-zA-Z0-9]{6}$/.test(basename(root.canonical)) ||
      isContained(root.canonical, PACKAGE_DIRECTORY)) return unavailable();
  const parent = await inspectPath(join(root.canonical, HARNESS), true);
  if (!parent || (await readFixtureFile(root, FIXTURE_MARKER)).bytes.toString('utf8') !== FIXTURE_ID + '\n') return unavailable();
  const final = await inspectPath(join(root.canonical, HARNESS), true);
  if (!final || !sameStamp(parent, final)) return changed();
  return root;
}

interface FixtureFile {readonly bytes: Buffer; readonly fact: Image; readonly stat: BigIntStats}

export async function readFixtureFile(root: ProjectRoot, name: string): Promise<FixtureFile> {
  if (!paths.includes(name)) return unavailable();
  const absolute = join(root.canonical, name);
  const stat = await inspectPath(absolute, false);
  if (!stat || stat.size < 0n || stat.size > BigInt(DATA_IMAGE_LIMIT)) return unavailable();
  const bytes = Buffer.alloc(Number(stat.size));
  const handle = await fs.open(absolute, constants.O_RDONLY | noFollow);
  try {
    const verify = async () => {
      const current = await inspectPath(absolute, false);
      if (!current || !sameStamp(current, stat) || !sameStamp(stat, await handle.stat({bigint: true}))) return changed();
    };
    await verify();
    for (let offset = 0; offset < bytes.length;) {
      const {bytesRead} = await handle.read(bytes, offset, bytes.length - offset, offset);
      if (!bytesRead) return changed();
      offset += bytesRead;
    }
    await verify();
  } finally { await handle.close(); }
  return {bytes, stat, fact: image(stat, bytes)};
}

async function names(root: ProjectRoot, directory: string, expected: readonly string[], excluded: readonly string[]) {
  const dir = await fs.opendir(join(root.canonical, directory), {encoding: 'buffer'} as unknown as Parameters<typeof fs.opendir>[1]);
  const seen = new Set<string>();
  const allowed = new Set([...expected, ...excluded]);
  try {
    for (;;) {
      const entry = await dir.read();
      if (!entry) break;
      if (!Buffer.isBuffer(entry.name)) return unavailable();
      const name = decodeUtf8(entry.name);
      if (!allowed.has(name) || seen.has(name)) return unavailable();
      seen.add(name);
    }
  } finally { await dir.close(); }
  if (seen.size !== allowed.size) return unavailable();
}

export type FixtureAccess = {lock: SyncLock} | {stage: BigIntStats};
export interface FixtureObservation {
  readonly root: ProjectRoot;
  readonly anchors: Awaited<ReturnType<typeof probeUpgradeStage>> & {harness: BigIntStats};
  readonly directories: ReadonlyMap<string, BigIntStats>;
  readonly files: ReadonlyMap<string, FixtureFile>;
  readonly unchanged: string;
  readonly beforeWriteFacts: string;
  readonly package: string;
  readonly profile: string;
}

export async function observeFixture(root: ProjectRoot, access?: FixtureAccess): Promise<FixtureObservation> {
  const lock = access && 'lock' in access ? access.lock : undefined;
  const offline = access && 'stage' in access ? access.stage : undefined;
  const gate = lock ? migrationLease.observe(root, lock) : offline ? () => inspectUpgradeSync(root, offline) : installerSyncObserver(root);
  const checkGate = async () => {
    const state = await gate();
    if (state.status !== 'clear' || state.stateHash !== null || !lock && hasLocalSyncOwner(root)) {
      return refuseMigration(state.status === 'locked' ? 'SYNC_LOCKED' : 'MIGRATION_FIXTURE_STATE_UNAVAILABLE');
    }
  };
  await checkGate();
  const anchors = await probeUpgradeStage(root);
  if (!anchors.harness || (offline ? !anchors.stage || !sameStamp(anchors.stage, offline) : !lock && anchors.stage)) return changed();
  const rootStat = anchors.root;
  const harness = anchors.harness;
  const dirs = new Map<string, BigIntStats>([['', rootStat], [HARNESS, harness]]);
  for (const dir of directories) {
    if (dirs.has(dir)) continue;
    const fact = await inspectPath(join(root.canonical, dir), true);
    if (!fact || fact.dev !== rootStat.dev) return unavailable();
    dirs.set(dir, fact);
  }
  for (const dir of directories) {
    const children = all.filter(name => posix.dirname(name) === (dir || '.')).map(name => posix.basename(name));
    const transient = dir === HARNESS ?
      [...(lock ? [posix.basename(LOCK)] : []), ...(anchors.stage ? [posix.basename(UPGRADE_STAGING)] : [])] : [];
    await names(root, dir, children, transient);
  }

  const files = new Map<string, FixtureFile>();
  for (const name of paths) {
    const item = await readFixtureFile(root, name);
    if (item.stat.dev !== harness.dev) return unavailable();
    files.set(name, item);
  }
  const text = (name: string) => decodeUtf8(files.get(name)!.bytes);
  if (text(FIXTURE_MARKER) !== FIXTURE_ID + '\n') return unavailable();
  verifyFixtureSource(text(FIXTURE_SOURCE), text(CONFIG_PATH));
  const manifest = parseManifest(files.get(MANIFEST_PATH)!.bytes);
  let packageObserver: InstallerObserver | undefined;
  const pkg = await inspectPackage(PACKAGE_DIRECTORY, new ObservationBudget(), undefined, observer => { packageObserver = observer; });
  const compatibility = assessCompatibility(COMPATIBILITY_REGISTRY, manifest.framework_version, pkg.frameworkVersion, manifest.schema_version);
  if (compatibility.code !== 'RECOGNIZED_IDENTITY' || !compatibility.sourceProfile ||
      pkg.assets.some(row => row.issue) || manifest.files.some(row => !corePaths.includes(row.path))) return unavailable();
  for (const resource of pkg.assets) {
    if (resource.group !== 'core' || resource.owner !== 'framework') continue;
    const installed = manifest.files.find(row => row.path === resource.path);
    if (!installed || installed.installed_hash !== resource.hash ||
        files.get(resource.path)?.fact.hash !== resource.hash) return unavailable();
  }
  await checkGate();
  for (const [dir, stat] of dirs) {
    const current = await inspectPath(join(root.canonical, dir), true);
    if (!current || !sameStamp(stat, current)) return changed();
  }
  for (const [name, {stat}] of files) {
    const current = await inspectPath(join(root.canonical, name), false);
    if (!current || !sameStamp(stat, current)) return changed();
  }
  const facts = await packageObserver!.facts();
  const pkgHash = definitionHash('harness-fixture-package-v1', [pkg,
    [...facts.stamps].map(([name, value]) => [name, stamp(value)]),
    [...facts.listings].map(([name, value]) => [name, [...value].sort()])]);
  await checkGate();
  const nonTargets = [...files].filter(([name]) => !ordinary.has(name)).map(([name, item]) => [name, item.fact]);
  const unchanged = definitionHash('harness-fixture-unchanged-v1', [nonTargets,
    [...dirs].map(([name, value]) => [name, changedParents.has(name) ? stableIdentity(stamp(value)) : stamp(value)])]);
  const beforeWriteFacts = definitionHash('harness-fixture-reviewed-facts-v1', [unchanged,
    [...dirs].filter(([name]) => name !== HARNESS).map(([name, value]) => [name, stamp(value)]),
    [...files].map(([name, item]) => [name, item.fact])]);
  return {root, anchors: {...anchors, harness}, files, directories: dirs, unchanged, beforeWriteFacts,
    package: pkgHash, profile: compatibility.sourceProfile};
}

export function fixtureDataset(observation: FixtureObservation) {
  return Object.fromEntries(FIXTURE_TARGETS.map(name => [name, parseYaml(decodeUtf8(observation.files.get(name)!.bytes))]));
}

export function sameFixture(before: FixtureObservation, after: FixtureObservation): boolean {
  return before.root.canonical === after.root.canonical && before.beforeWriteFacts === after.beforeWriteFacts &&
    before.package === after.package && before.profile === after.profile &&
    equal(stableIdentity(stamp(before.anchors.harness)), stableIdentity(stamp(after.anchors.harness)));
}
