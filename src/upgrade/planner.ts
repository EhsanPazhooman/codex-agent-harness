import type { BigIntStats } from 'node:fs';
import { validateConfig } from '../config/validation';
import { InfrastructureError } from '../infrastructure/errors';
import { hashBytes } from '../infrastructure/hashing';
import { isContained, type ProjectRoot } from '../infrastructure/paths';
import { parseYaml } from '../infrastructure/yaml';
import { inspectPackage, type PackageCatalog } from '../installer/assets';
import { CATALOG, CONFIG_PATH, IGNORE_PATH, MANIFEST_PATH, MARKERS, PACKAGE_DIRECTORY, pathOrder } from '../installer/catalog';
import { parseManifest, serializeManifest } from '../installer/manifest';
import { decodeUtf8, InstallerObserver, ObservationBudget, resolveInstallerRoot, type InstallerFacts } from '../installer/observation';
import { remnants } from '../installer/publication';
import type { AssetDestination, Manifest, PlanDiagnostic } from '../installer/types';
import { definitionHash } from '../migration/registry';
import { hasLocalSyncOwner, inspectUpgradeSync, installerSyncObserver, upgradeLeaseObserver, type SyncLock } from '../sync';
import { assessCompatibility, COMPATIBILITY_REGISTRY, isCompatibilityRegistry, type CompatibilityRegistry } from './compatibility';
import type { UpgradePlan, UpgradeResource } from './types';

type ObservedFile = Awaited<ReturnType<InstallerObserver['observe']>>;
type Presence = 'absent' | 'present' | 'unverified';
type ManifestState = UpgradePlan['manifest']['state'];

export type UpgradeAccess = {lock: SyncLock} | {stage: BigIntStats};

export interface UpgradeObservation {
  readonly plan: UpgradePlan;
  readonly root?: ProjectRoot;
  readonly facts?: InstallerFacts;
  readonly packageFacts?: InstallerFacts;
  readonly originalManifest?: Buffer;
  readonly targetBytes?: ReadonlyMap<string, Buffer>;
  readonly packageBytes?: ReadonlyMap<string, Buffer>;
  /** Detached fresh bytes for a forward preview, available only to internal callers. */
  readonly candidates: ReadonlyMap<string, Buffer>;
}

const hash = (bytes: Buffer | null | undefined) => bytes ? hashBytes(bytes) : null;
const presence = (file: ObservedFile | null): Presence => file ? file.present ? 'present' : 'absent' : 'unverified';

function ordered(items: PlanDiagnostic[]): readonly PlanDiagnostic[] {
  return Object.freeze(items.sort((a, b) => pathOrder(a.path ?? '', b.path ?? '') || pathOrder(a.code, b.code))
    .map(item => Object.freeze(item)));
}

function stamps(facts: InstallerFacts) {
  return [...facts.stamps].sort(([a], [b]) => pathOrder(a, b)).map(([name, stat]) => [
    name, stat.dev, stat.ino, stat.mode, stat.nlink, stat.size, stat.birthtimeNs, stat.mtimeNs, stat.ctimeNs,
  ].map(String));
}

function diagnostic(error: unknown, fallback: string): string {
  if (error instanceof InfrastructureError &&
      ['INSTALL_OBSERVATION_LIMIT', 'YAML_LIMIT', 'SCHEMA_ASSET_ERROR', 'RECOVERY_REQUIRED'].includes(error.code)) {
    return error.code;
  }
  return fallback;
}

function schemaMarker(bytes: Buffer): number | null {
  // Only for the diagnostic after the accepted parser explicitly refused the schema.
  const parsed = parseYaml(decodeUtf8(bytes));
  const version = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed.schema_version : null;
  return typeof version === 'number' && Number.isSafeInteger(version) ? version : null;
}

function sharedDecision(path: string, file: ObservedFile, installed: string | null, current: string | null,
  warnings: PlanDiagnostic[]): string {
  if (!file.bytes) return installed ? 'MISSING_OWNED_FILE' : 'CORE_FILE_MISSING';
  try {
    const text = decodeUtf8(file.bytes);
    if (path === CONFIG_PATH && !validateConfig(parseYaml(text)).source.include.length) {
      warnings.push({path, code: 'EMPTY_SOURCE_SCOPE'});
    }
  } catch (error) {
    if (path === CONFIG_PATH && error instanceof InfrastructureError && error.code === 'UNSUPPORTED_SCHEMA_VERSION') {
      return 'UNSUPPORTED_CONFIG_SCHEMA';
    }
    return diagnostic(error, path === CONFIG_PATH ? 'INVALID_CONFIG' : 'INVALID_RESOURCE_ENCODING');
  }
  return installed === null ? 'PRESERVE_UNOWNED' : current === installed ? 'SHARED_UNCHANGED' : 'SHARED_DRIFT';
}

function frameworkDecision(file: ObservedFile, installed: string | null, current: string | null,
  candidate: string | null, compatible: boolean, forward: boolean): [UpgradeResource['action'], string] {
  if (!file.bytes) return ['blocked', installed ? 'MISSING_OWNED_FILE' : 'CORE_FILE_MISSING'];
  try { decodeUtf8(file.bytes); } catch { return ['blocked', 'INVALID_RESOURCE_ENCODING']; }
  if (!installed) return ['blocked', 'OWNERSHIP_CONFLICT'];
  if (installed !== current) return ['blocked', 'OWNED_FILE_CHANGED'];
  if (!candidate) return ['blocked', 'CANDIDATE_UNAVAILABLE'];
  if (!compatible) return ['blocked', 'COMPATIBILITY_REFUSED'];
  if (candidate === installed) return ['keep', 'OWNED_FILE_MATCHES'];
  return forward ? ['replace', 'VERIFIED_FORWARD_CANDIDATE'] : ['blocked', 'PACKAGE_HASH_MISMATCH'];
}

function resource(asset: AssetDestination, observed: ObservedFile | null, manifest: Manifest | null,
  candidateHash: string | null, compatible: boolean, forward: boolean,
  blockers: PlanDiagnostic[], reviewItems: PlanDiagnostic[], warnings: PlanDiagnostic[]): UpgradeResource {
  const {path, owner, group} = asset;
  const installedHash = manifest?.files.find(entry => entry.path === path)?.installed_hash ?? null;
  const currentHash = hash(observed?.bytes);
  const ownership = installedHash ? owner : !observed || !manifest ? 'unknown' : observed.present ? 'unowned' : 'absent';
  let action: UpgradeResource['action'];
  let reason: string;
  if (group === 'native') {
    action = 'deferred';
    reason = installedHash ? 'NATIVE_OWNERSHIP_CLAIM' : !observed ? 'NATIVE_PATH_UNVERIFIED' :
      observed.present ? 'NATIVE_UNOWNED_CONFLICT' : 'NATIVE_DEFERRED';
    if (reason !== 'NATIVE_DEFERRED') blockers.push({path, code: reason});
  } else if (!observed) {
    [action, reason] = ['blocked', 'DESTINATION_UNOBSERVED'];
  } else if (owner === 'shared') {
    reason = sharedDecision(path, observed, installedHash, currentHash, warnings);
    action = ['PRESERVE_UNOWNED', 'SHARED_UNCHANGED', 'SHARED_DRIFT'].includes(reason) ? 'preserve' : 'blocked';
    if (action === 'preserve') {
      if (path === 'AGENTS.md') reviewItems.push({path, code: 'REVIEW_PROJECT_INSTRUCTIONS'});
      if (path === IGNORE_PATH) reviewItems.push({path, code: 'REVIEW_IGNORE_BLOCK'});
      if (reason === 'SHARED_DRIFT') warnings.push({path, code: reason});
    }
  } else if (!manifest) {
    [action, reason] = ['blocked', 'MANIFEST_BLOCKS_UPGRADE'];
  } else {
    [action, reason] = frameworkDecision(observed, installedHash, currentHash, candidateHash, compatible, forward);
  }
  if (action === 'blocked' && observed && !['COMPATIBILITY_REFUSED', 'MANIFEST_BLOCKS_UPGRADE'].includes(reason)) {
    blockers.push({path, code: reason});
  }
  return {path, owner, ownership, currentHash, installedHash, candidateHash, action, reason};
}

function refusal(registry: CompatibilityRegistry, code: string): UpgradeObservation {
  const plan: UpgradePlan = Object.freeze({
    status: 'refused', sourceVersion: null, targetVersion: null, registry: registryReport(registry), compatibility: null,
    manifest: Object.freeze({state: 'unreadable', schemaVersion: null, currentHash: null, action: 'blocked', candidateHash: null}),
    resources: Object.freeze(CATALOG.map(({path, owner, group}): UpgradeResource => Object.freeze({
      path, owner, ownership: 'unknown', currentHash: null, installedHash: null, candidateHash: null,
      action: group === 'native' ? 'deferred' : 'blocked', reason: group === 'native' ? 'NATIVE_DEFERRED' : code,
    }))),
    blockers: ordered([{code}]), reviewItems: Object.freeze([]), warnings: Object.freeze([]),
    state: Object.freeze({sync: 'unverified', hash: null, installerRemnants: 'unverified', upgradeStaging: 'unverified',
      markers: Object.freeze(MARKERS.map(({path}) => Object.freeze({path, state: 'unverified' as const})))}),
    migration: 'unknown', datasetValidation: 'not_performed', native: 'NATIVE_DEFERRED',
    nativeConfig: 'unverified', nativeVerified: false, completeInstallationVerified: false, reviewFingerprint: null,
  });
  return {plan, candidates: new Map()};
}

function registryReport(registry: CompatibilityRegistry) {
  return Object.freeze({id: registry.id, identity: registry.identity, migrationRegistry: registry.migrations.identity});
}

async function observe(rootInput: string, packageDirectory: string, registry: CompatibilityRegistry,
  fixture: boolean, access?: UpgradeAccess, sharedBudget?: ObservationBudget): Promise<UpgradeObservation> {
  let root: ProjectRoot;
  try { root = await resolveInstallerRoot(rootInput); }
  catch { return refusal(registry, 'UNSAFE_INSTALL_PATH'); }
  if (fixture && (isContained(packageDirectory, root.canonical) || isContained(root.canonical, packageDirectory))) {
    return refusal(registry, 'UNSAFE_PACKAGE_FIXTURE');
  }
  const budget = sharedBudget ?? new ObservationBudget();
  const observer = new InstallerObserver(root, 'target', budget);
  const blockers: PlanDiagnostic[] = [];
  const reviewItems: PlanDiagnostic[] = [];
  const warnings: PlanDiagnostic[] = [];
  const owned = access && 'lock' in access;
  const gate = owned ? upgradeLeaseObserver(root, access.lock) : access && 'stage' in access ? async () => {
    const result = await inspectUpgradeSync(root, access.stage);
    return {...result, status: result.localOwner ? 'locked' as const : result.status};
  } : installerSyncObserver(root);
  let initial: Awaited<ReturnType<typeof gate>>;
  try {
    await observer.verify();
    initial = await gate();
  } catch (error) { return refusal(registry, diagnostic(error, 'UNSAFE_INSTALL_PATH')); }

  const captured = new Map<string, Buffer>();
  const targetBytes = new Map<string, Buffer>();
  const candidates = new Map<string, Buffer>();
  let pkg: PackageCatalog | undefined;
  let packageObserver: InstallerObserver | undefined;
  try {
    pkg = await inspectPackage(packageDirectory, budget, (path, bytes) => captured.set(path, Buffer.from(bytes)),
      retained => { packageObserver = retained; });
  } catch (error) { blockers.push({code: diagnostic(error, 'PACKAGE_OBSERVATION_UNVERIFIED')}); }
  const targetVersion = pkg?.frameworkVersion ?? null;
  if (!targetVersion) blockers.push({code: 'PACKAGE_VERSION_UNAVAILABLE'});

  async function file(path: string, readBytes: boolean): Promise<ObservedFile | null> {
    try {
      const observed = await observer.observe(path, readBytes);
      if (access && observed.bytes) targetBytes.set(path, Buffer.from(observed.bytes));
      return observed;
    }
    catch (error) {
      blockers.push({path, code: diagnostic(error, 'UNSAFE_INSTALL_PATH')});
      return null;
    }
  }

  const manifestFile = await file(MANIFEST_PATH, true);
  const originalManifest = manifestFile?.bytes ?? undefined;
  let manifest: Manifest | null = null;
  let manifestState: ManifestState = manifestFile ? 'absent' : 'unreadable';
  let schemaVersion: number | null = null;
  if (originalManifest) {
    try {
      manifest = parseManifest(originalManifest);
      manifestState = 'observed';
      schemaVersion = manifest.schema_version;
    } catch (error) {
      const unsupported = error instanceof InfrastructureError && error.code === 'UNSUPPORTED_SCHEMA_VERSION';
      manifestState = unsupported ? 'unsupported' : 'invalid';
      if (unsupported) schemaVersion = schemaMarker(originalManifest);
      blockers.push({path: MANIFEST_PATH, code: unsupported ? 'UNSUPPORTED_SCHEMA_VERSION' : diagnostic(error, 'INVALID_MANIFEST')});
    }
  } else {
    blockers.push({path: MANIFEST_PATH, code: manifestFile ? 'MISSING_MANIFEST' : 'MANIFEST_UNREADABLE'});
  }
  const compatibility = manifest ? assessCompatibility(registry, manifest.framework_version, targetVersion, schemaVersion) : null;
  const forward = compatibility?.code === 'SUPPORTED_RESOURCE_TRANSITION';
  const compatible = forward || compatibility?.code === 'RECOGNIZED_IDENTITY';
  if (compatibility && !compatible && compatibility.code !== 'PACKAGE_VERSION_UNAVAILABLE') {
    blockers.push({code: compatibility.code});
  }

  const resources: UpgradeResource[] = [];
  for (const asset of CATALOG) {
    const available = pkg?.assets.find(item => item.path === asset.path);
    if (available?.issue) {
      (asset.group === 'native' && available.issue !== 'INSTALL_OBSERVATION_LIMIT' ? warnings : blockers)
        .push({path: asset.path, code: available.issue});
    }
    let candidateHash: string | null = null;
    if (asset.group === 'core' && asset.owner === 'framework') {
      const capturedHash = hash(captured.get(asset.path));
      if (capturedHash !== (available?.hash ?? null)) blockers.push({path: asset.path, code: 'PACKAGE_ASSET_HASH_MISMATCH'});
      else candidateHash = capturedHash;
    }
    const observed = await file(asset.path, true);
    if (asset.path === CONFIG_PATH && !observed) blockers.push({path: CONFIG_PATH, code: 'CONFIG_UNREADABLE'});
    resources.push(resource(asset, observed, manifest, candidateHash, compatible, forward, blockers, reviewItems, warnings));
  }
  const markers: UpgradePlan['state']['markers'][number][] = [];
  for (const {path} of MARKERS) {
    const state = owned && path === '.harness/sync-state.lock.yaml' ? 'absent' : presence(await file(path, false));
    markers.push(Object.freeze({path, state}));
  }

  let sync: UpgradePlan['state']['sync'] = 'unverified';
  let stateHash = null;
  try {
    const final = await gate();
    sync = initial.status === 'recovery_required' || final.status === 'recovery_required' ? 'recovery_required' :
      initial.status === 'locked' || final.status === 'locked' ? 'locked' : 'clear';
    if (initial.stateHash !== final.stateHash) blockers.push({code: 'INSTALL_OBSERVATION_CHANGED'});
    if (sync === 'clear') stateHash = final.stateHash;
  } catch { sync = 'recovery_required'; }
  let facts: InstallerFacts | undefined;
  let packageFacts: InstallerFacts | undefined;
  try {
    packageFacts = await packageObserver?.facts();
    facts = await observer.facts();
  } catch { blockers.push({code: 'INSTALL_OBSERVATION_CHANGED'}); }
  if (!owned && sync === 'clear' && hasLocalSyncOwner(root)) sync = 'locked';
  if (sync !== 'clear') blockers.push({code: sync === 'locked' ? 'SYNC_LOCKED' : 'RECOVERY_REQUIRED'});
  const rootListing = facts?.listings.get('');
  const harnessListing = facts?.listings.get('.harness');
  const installerRemnants = rootListing && facts ? (remnants(facts) ? 'present' : 'absent') : 'unverified';
  const upgradeStaging = harnessListing ? (harnessListing.has('upgrade-staging') ? 'present' : 'absent') :
    rootListing && !rootListing.has('.harness') ? 'absent' : 'unverified';
  if (installerRemnants !== 'absent') blockers.push({code: installerRemnants === 'present' ?
    'INSTALL_STAGING_PRESENT' : 'INSTALL_STAGING_UNVERIFIED'});
  if (upgradeStaging !== 'absent') blockers.push({code: upgradeStaging === 'present' ?
    'UPGRADE_STAGING_PRESENT' : 'UPGRADE_STAGING_UNVERIFIED'});
  const codexListing = facts?.listings.get('.codex');
  const nativeConfig = codexListing ? (codexListing.has('config.toml') ? 'present' : 'absent') :
    rootListing && !rootListing.has('.codex') ? 'absent' : 'unverified';
  if (!blockers.length && (!packageFacts || !facts)) blockers.push({code: 'INSTALL_OBSERVATION_CHANGED'});

  let manifestCandidateHash = null;
  if (!blockers.length && forward && manifest) {
    try {
      for (const row of resources) {
        if (row.action === 'replace') candidates.set(row.path, captured.get(row.path)!);
      }
      const bytes = Buffer.from(serializeManifest({
        schema_version: manifest.schema_version, framework_version: targetVersion,
        files: manifest.files.map(entry => {
          const replacement = candidates.get(entry.path);
          return replacement ? {...entry, installed_hash: hashBytes(replacement)} : entry;
        }),
      }));
      manifestCandidateHash = hashBytes(bytes);
      candidates.set(MANIFEST_PATH, bytes);
    } catch {
      candidates.clear();
      blockers.push({code: 'MANIFEST_CANDIDATE_INVALID'});
    }
  }
  const status = blockers.length ? 'refused' : forward ? 'review_required' : 'unchanged';
  const report: Omit<UpgradePlan, 'reviewFingerprint'> = {
    status, sourceVersion: manifest?.framework_version ?? null, targetVersion, registry: registryReport(registry), compatibility,
    manifest: Object.freeze({state: manifestState, schemaVersion, currentHash: hash(originalManifest),
      action: status === 'refused' ? 'blocked' : forward ? 'replace' : 'keep', candidateHash: manifestCandidateHash}),
    resources: Object.freeze(resources.map((row): UpgradeResource => Object.freeze(
      status === 'refused' && row.action === 'replace' ? {...row, action: 'blocked', reason: 'PLAN_REFUSED'} : row))),
    blockers: ordered(blockers), reviewItems: ordered(reviewItems), warnings: ordered(warnings),
    state: Object.freeze({sync, hash: stateHash, installerRemnants, upgradeStaging, markers: Object.freeze(markers)}),
    migration: compatibility?.migration ?? 'unknown', datasetValidation: 'not_performed',
    native: 'NATIVE_DEFERRED', nativeConfig, nativeVerified: false, completeInstallationVerified: false,
  };
  const reviewFingerprint = status === 'review_required' && facts && packageFacts ?
    definitionHash('harness-core-upgrade-review-v1', [
      root.canonical, packageDirectory, stamps(facts), stamps(packageFacts), report,
    ]) : null;
  return {plan: Object.freeze({...report, reviewFingerprint}), root, facts, packageFacts, originalManifest, candidates,
    targetBytes: access ? targetBytes : undefined, packageBytes: access ? captured : undefined};
}

/** Fresh private observation, tied to the actual compiled package layout. */
export function observeUpgrade(root: string, access?: UpgradeAccess, budget?: ObservationBudget): Promise<UpgradeObservation> {
  return observe(root, PACKAGE_DIRECTORY, COMPATIBILITY_REGISTRY, false, access, budget);
}

/** Internal disposable-fixture seam. It is absent from the public upgrade module. */
export async function observeUpgradeFixture(root: string, directory: string,
  registry: CompatibilityRegistry, access?: UpgradeAccess, budget?: ObservationBudget): Promise<UpgradeObservation> {
  if (!isCompatibilityRegistry(registry)) return refusal(COMPATIBILITY_REGISTRY, 'INVALID_COMPATIBILITY_REGISTRY');
  try { directory = (await resolveInstallerRoot(directory)).canonical; }
  catch { return refusal(registry, 'UNSAFE_PACKAGE_FIXTURE'); }
  return observe(root, directory, registry, true, access, budget);
}
