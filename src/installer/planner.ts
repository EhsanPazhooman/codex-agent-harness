import { validateConfig } from '../config/validation';
import { InfrastructureError } from '../infrastructure/errors';
import { hashBytes } from '../infrastructure/hashing';
import { parseYaml, serializeYaml } from '../infrastructure/yaml';
import { installerSyncObserver, type SyncLock } from '../sync';
import { inspectPackage } from './assets';
import { CONFIG_PATH, IGNORE_BLOCK, IGNORE_PATH, MANIFEST_PATH, MARKERS, PACKAGE_DIRECTORY, pathOrder } from './catalog';
import { parseManifest } from './manifest';
import { decodeUtf8, InstallerObserver, ObservationBudget, resolveInstallerRoot } from './observation';
import type { DestinationPlan, InstallationPlan, Manifest, PlanDiagnostic } from './types';

type Observation = Awaited<ReturnType<InstallerObserver['observe']>>;
type Config = ReturnType<typeof validateConfig>;
type Configuration = InstallationPlan['configuration'];
type Action = DestinationPlan['action'];

function codeOf(error: unknown): string {
  return error instanceof InfrastructureError ? error.code : 'UNSAFE_INSTALL_PATH';
}

function ordered(items: PlanDiagnostic[]): readonly PlanDiagnostic[] {
  return Object.freeze(items.sort((a, b) => pathOrder(a.path ?? '', b.path ?? '') || pathOrder(a.code, b.code))
    .map(item => Object.freeze(item)));
}

function prepareConfig(input: unknown): {config: Config; hash: string} | null {
  if (input === undefined) return null;
  const config = validateConfig(input);
  return {config, hash: hashBytes(Buffer.from(serializeYaml(config)))};
}

function compareConfig(bytes: Buffer | null, supplied: ReturnType<typeof prepareConfig>, invalidInput: boolean): {
  configuration: Configuration; candidateHash: string | null; issue?: string;
} {
  if (!bytes) {
    if (invalidInput) return {configuration: {state: 'invalid', emptyScope: null}, candidateHash: null, issue: 'INVALID_CONFIG'};
    if (!supplied) return {configuration: {state: 'absent', emptyScope: null}, candidateHash: null, issue: 'MISSING_CONFIG'};
    return {configuration: {state: 'provided', emptyScope: !supplied.config.source.include.length}, candidateHash: supplied.hash};
  }
  try {
    const config = validateConfig(parseYaml(decodeUtf8(bytes)));
    const issue = invalidInput ? 'INVALID_CONFIG' :
      supplied && serializeYaml(config) !== serializeYaml(supplied.config) ? 'CONFIG_CONFLICT' : undefined;
    return {configuration: {state: 'existing', emptyScope: !config.source.include.length},
      candidateHash: hashBytes(bytes), issue};
  } catch {
    return {configuration: {state: 'invalid', emptyScope: null}, candidateHash: null, issue: 'INVALID_CONFIG'};
  }
}

function classify(manifest: InstallationPlan['manifest']['state'], ownership: DestinationPlan['ownership'],
  current: string | null, recorded: string | null, candidate: string | null, shared: boolean): [Action, string] {
  if (!current && recorded) return ['blocked', 'MISSING_OWNED_FILE'];
  if (current && shared) return ['preserve', recorded ? (recorded === current ? 'SHARED_UNCHANGED' : 'SHARED_DRIFT') : 'PRESERVE_UNOWNED'];
  if (manifest !== 'current' && manifest !== 'absent') return ['blocked', 'MANIFEST_BLOCKS_INIT'];
  if (current && ownership === 'unowned') return ['blocked', 'OWNERSHIP_CONFLICT'];
  if (current && current !== recorded) return ['blocked', 'OWNED_FILE_CHANGED'];
  if (candidate === null) return ['blocked', 'CANDIDATE_UNAVAILABLE'];
  if (current && recorded !== candidate) return ['blocked', 'PACKAGE_HASH_MISMATCH'];
  return current ? ['keep', 'OWNED_FILE_MATCHES'] : ['create', 'DESTINATION_ABSENT'];
}

export async function planInstallation(rootInput: string, newConfig?: unknown): Promise<InstallationPlan> {
  return (await observeInstallation(rootInput, newConfig)).plan;
}

/** Internal detached inputs and evidence for the installer. */
export async function observeInstallation(rootInput: string, newConfig?: unknown, execution?: {
  lock?: SyncLock; budget?: ObservationBudget;
}) {
  let supplied = null;
  let invalidInput = false;
  try { supplied = prepareConfig(newConfig); } catch { invalidInput = true; }
  const root = await resolveInstallerRoot(rootInput);
  const budget = execution?.budget ?? new ObservationBudget();
  const observer = new InstallerObserver(root, 'target', budget);
  const blockers: PlanDiagnostic[] = [];
  const manualReview: PlanDiagnostic[] = [];
  const nativeDeferred: PlanDiagnostic[] = [];
  const warnings: PlanDiagnostic[] = [];
  const requiredDirectories = new Set<string>();

  const gate = installerSyncObserver(root, execution?.lock);
  await observer.verify();
  const initialGate = await gate();
  const candidates = new Map<string, Buffer>();
  let packageObserver: InstallerObserver | undefined;
  const pkg = await inspectPackage(PACKAGE_DIRECTORY, budget, execution && ((path, bytes) => candidates.set(path, bytes)),
    execution && (packageFiles => { packageObserver = packageFiles; }));
  if (execution) {
    if (supplied) candidates.set(CONFIG_PATH, Buffer.from(serializeYaml(supplied.config)));
    candidates.set(IGNORE_PATH, Buffer.from(IGNORE_BLOCK));
  }
  if (!pkg.frameworkVersion) blockers.push({code: 'PACKAGE_VERSION_UNAVAILABLE'});

  async function observe(path: string, readBytes: boolean, issues: PlanDiagnostic[]): Promise<Observation | null> {
    try { return await observer.observe(path, readBytes); }
    catch (error) {
      const code = codeOf(error);
      (code === 'INSTALL_OBSERVATION_LIMIT' ? blockers : issues).push({path, code});
      return null;
    }
  }

  const manifestFile = await observe(MANIFEST_PATH, true, blockers);
  const manifestHash = manifestFile?.bytes ? hashBytes(manifestFile.bytes) : null;
  let manifest: Manifest | null = null;
  let manifestState: InstallationPlan['manifest']['state'] = manifestFile ? 'absent' : 'unreadable';
  if (manifestFile?.bytes) {
    try {
      manifest = parseManifest(manifestFile.bytes);
      manifestState = !pkg.frameworkVersion ? 'package_unavailable' :
        manifest.framework_version === pkg.frameworkVersion ? 'current' : 'upgrade_required';
      if (manifestState === 'upgrade_required') blockers.push({path: MANIFEST_PATH, code: 'UPGRADE_REQUIRED'});
    } catch (error) {
      const code = codeOf(error);
      blockers.push({path: MANIFEST_PATH, code});
      manifestState = code === 'UNSUPPORTED_SCHEMA_VERSION' ? 'unsupported' : 'invalid';
    }
  }

  let configuration: Configuration = {state: 'unreadable', emptyScope: null};
  const destinations: DestinationPlan[] = [];
  for (const {hash, issue, ...asset} of pkg.assets) {
    const {path, group, owner} = asset;
    const native = group === 'native';
    const issues = native ? nativeDeferred : blockers;
    if (native) nativeDeferred.push({path, code: 'NATIVE_DEFERRED'});
    if (issue) (issue === 'INSTALL_OBSERVATION_LIMIT' ? blockers : issues).push({path, code: issue});
    const observed = await observe(path, true, issues);
    const currentHash = observed?.bytes ? hashBytes(observed.bytes) : null;
    const installedHash = manifest?.files.find(entry => entry.path === path)?.installed_hash ?? null;
    const ownership = installedHash ? owner :
      !observed || (manifestState !== 'absent' && !manifest) ? 'unknown' : observed.present ? 'unowned' : 'absent';
    let candidateHash = path === IGNORE_PATH ? hashBytes(Buffer.from(IGNORE_BLOCK)) : hash;
    let configIssue: string | undefined;
    if (path === CONFIG_PATH && observed) {
      const compared = compareConfig(observed.bytes, supplied, invalidInput);
      configuration = compared.configuration;
      candidateHash = compared.candidateHash;
      configIssue = compared.issue;
      if (configuration.emptyScope) warnings.push({path, code: 'EMPTY_SOURCE_SCOPE'});
    }
    let [action, reason] = classify(manifestState, ownership, currentHash, installedHash, candidateHash, owner === 'shared');
    if (!observed) [action, reason] = ['blocked', 'DESTINATION_UNOBSERVED'];
    else if (configIssue) [action, reason] = ['blocked', configIssue];
    else if (issue && reason === 'CANDIDATE_UNAVAILABLE') reason = issue;
    if (action === 'blocked' && observed && reason !== issue && reason !== 'MANIFEST_BLOCKS_INIT') issues.push({path, code: reason});
    if (action === 'preserve') {
      if (path === 'AGENTS.md') manualReview.push({path, code: 'REVIEW_PROJECT_INSTRUCTIONS'});
      if (path === IGNORE_PATH) manualReview.push({path, code: 'REVIEW_IGNORE_BLOCK'});
      if (reason === 'SHARED_DRIFT') warnings.push({path, code: reason});
    }
    if (native) action = 'deferred';
    if (action === 'create') for (const directory of observed?.missingParents ?? []) requiredDirectories.add(directory);
    destinations.push(Object.freeze({...asset, ownership, currentHash, installedHash, candidateHash, action, reason}));
  }

  const managedData: InstallationPlan['managedData'][number][] = [];
  for (const {path} of MARKERS) {
    const observed = execution?.lock && path === '.harness/sync-state.lock.yaml' ? undefined :
      await observe(path, false, blockers);
    managedData.push(Object.freeze({path, state: observed === undefined ? 'absent' :
      observed ? observed.present ? 'present' : 'absent' : 'unknown'}));
  }
  const finalGate = await gate();
  const syncState = initialGate.status === 'recovery_required' || finalGate.status === 'recovery_required' ? 'recovery_required' :
    initialGate.status === 'locked' || finalGate.status === 'locked' ? 'locked' : 'clear';
  if (syncState !== 'clear') blockers.push({code: syncState === 'locked' ? 'SYNC_LOCKED' : 'RECOVERY_REQUIRED'});
  await observer.verify();

  const coreEligible = !blockers.length && !manualReview.length;
  const additions = destinations.some(item => item.action === 'create');
  const manifestAction = manifestState === 'current' ? !additions ? 'keep' : coreEligible ? 'record_additions' : 'blocked' :
    manifestState === 'absent' && coreEligible ? 'create' : 'blocked';
  if (manifestAction === 'create') for (const directory of manifestFile?.missingParents ?? []) requiredDirectories.add(directory);
  const plan: InstallationPlan = Object.freeze({
    frameworkVersion: pkg.frameworkVersion,
    manifest: Object.freeze({state: manifestState, frameworkVersion: manifest?.framework_version ?? null,
      currentHash: manifestHash, action: manifestAction}),
    configuration: Object.freeze(configuration),
    syncState, managedData: Object.freeze(managedData), destinations: Object.freeze(destinations),
    requiredDirectories: Object.freeze([...requiredDirectories].sort(pathOrder)),
    blockers: ordered(blockers), manualReview: ordered(manualReview), nativeDeferred: ordered(nativeDeferred),
    warnings: ordered(warnings), suggestedIgnoreBlock: IGNORE_BLOCK, coreEligible, completeInstallationVerified: false,
  });
  if (execution && initialGate.stateHash !== finalGate.stateHash) {
    throw new InfrastructureError('INSTALL_OBSERVATION_CHANGED', 'Sync state changed during installation observation.');
  }
  const packageFacts = execution ? await packageObserver?.facts() : undefined;
  return {plan, root, candidates, packageObserver, packageFacts, facts: execution ? await observer.facts() : undefined, ...finalGate};
}
