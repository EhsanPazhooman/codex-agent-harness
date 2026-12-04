import { isWellFormedText } from '../contracts/identities';
import { InfrastructureError } from '../infrastructure/errors';
import { hashBytes } from '../infrastructure/hashing';
import { acquireInstallerLease, installerSyncObserver, releaseSyncLock } from '../sync';
import { capture } from '../sync/intake';
import { MANIFEST_PATH, pathOrder } from './catalog';
import { parseManifest, serializeManifest } from './manifest';
import { ObservationBudget } from './observation';
import { observeInstallation } from './planner';
import { changed, Publication, remnants } from './publication';
import type { InstallationPlan, ManifestEntry, PlanDiagnostic } from './types';

interface Review { readonly fingerprint: string; readonly reason: string; }
export interface InstallationPreview {
  readonly plan: InstallationPlan;
  readonly reviewFingerprint: string;
  readonly execution: 'create' | 'review_required' | 'unchanged' | 'refused';
  readonly blockers: readonly PlanDiagnostic[];
}
export interface CoreInstallationResult {
  readonly outcome: 'installed' | 'unchanged';
  readonly created: readonly string[];
  readonly manifestHash: string;
  readonly nativeDeferred: InstallationPlan['nativeDeferred'];
  readonly manualReview: InstallationPlan['manualReview'];
  readonly warnings: InstallationPlan['warnings'];
  readonly sharedReviewAcknowledged: boolean;
  readonly completeInstallationVerified: false;
  readonly nativeVerified: false;
  readonly sourceFreshnessVerified: false;
}

export class InstallationRefusal extends InfrastructureError {
  constructor(readonly codes: readonly string[]) {
    super(codes[0], 'Core installation was refused. Inspect diagnostics before retrying.');
  }
}
function refuse(...codes: string[]): never { throw new InstallationRefusal(Object.freeze([...new Set(codes)])); }

export function validReview(fingerprint: string, reason: string): boolean {
  return /^sha256:[a-f0-9]{64}(?![\s\S])/.test(fingerprint) && !!reason.trim() &&
    Buffer.byteLength(reason) <= 4096 && isWellFormedText(reason) && !/[\x00-\x1f\x7f]/.test(reason);
}

function captureReview(input?: Review): Review | undefined {
  if (input === undefined) return undefined;
  try {
    const value = capture(input) as Partial<Review> | null;
    if (value && Object.keys(value).length === 2 && typeof value.fingerprint === 'string' &&
        typeof value.reason === 'string' && validReview(value.fingerprint, value.reason)) return value as Review;
  } catch { /* Invalid structured review. */ }
  return refuse('INVALID_INSTALL_REVIEW');
}

type Observed = Awaited<ReturnType<typeof observeInstallation>>;
const sortPairs = <T>(items: Map<string, T>) => [...items].sort(([a], [b]) => pathOrder(a, b));
function fingerprint(observation: Observed, leaseAdjusted = false): string {
  const {plan, root, facts, packageFacts, stateHash, createdHarness} = observation;
  if (!facts) return changed();
  const ignoreHarness = leaseAdjusted && createdHarness;
  const stamps = sortPairs(facts.stamps).filter(([name]) => !ignoreHarness || name !== '.harness')
    .map(([name, s]) => [
      name, String(s.dev), String(s.ino), String(s.mode), String(s.birthtimeNs),
      ...(name === '.harness' || name === '' ? [] :
        [String(s.nlink), String(s.size), String(s.mtimeNs), String(s.ctimeNs)]),
    ]);
  const listings = sortPairs(facts.listings).filter(([name]) => !ignoreHarness || name !== '.harness')
    .map(([name, names]) => [name, sortPairs(names).filter(([key]) =>
      !(name === '.harness' && key === 'sync-state.lock.yaml' && leaseAdjusted) &&
      !(name === '' && key === '.harness' && ignoreHarness))]);
  // A freshly created harness parent may only contain the genuine lease.
  if (ignoreHarness && (facts.listings.get('.harness')?.size !== 1 ||
      facts.listings.get('.harness')?.get('sync-state.lock.yaml') !== 'sync-state.lock.yaml')) return changed();
  const normalized = {...plan, requiredDirectories: plan.requiredDirectories.filter(path => path !== '.harness')};
  const packageFiles = sortPairs(packageFacts?.stamps ?? new Map()).filter(([, stat]) => stat.isFile())
    .map(([name, s]) => [name, String(s.dev), String(s.ino), String(s.size), String(s.mtimeNs), String(s.ctimeNs)]);
  return hashBytes(Buffer.from(JSON.stringify(['core-install-review-v1', root.canonical, stateHash,
    stamps, listings, packageFiles, normalized])));
}

function summarize(observation: Observed): InstallationPreview {
  const {plan, facts} = observation;
  const blockers = [...plan.blockers];
  if (plan.manifest.state === 'current' && plan.destinations.some(row => row.group === 'core' && row.action === 'create')) {
    blockers.push(Object.freeze({code: 'INSTALL_ADDITIONS_DEFERRED'}));
  }
  if (remnants(facts!)) blockers.push(Object.freeze({code: 'INSTALL_STAGING_PRESENT'}));
  return Object.freeze({plan, reviewFingerprint: fingerprint(observation), blockers: Object.freeze(blockers),
    execution: blockers.length ? 'refused' : plan.manifest.state === 'current' ? 'unchanged' :
      plan.manualReview.length ? 'review_required' : 'create'});
}

export async function previewCoreInstallation(root: string, newConfig?: unknown): Promise<InstallationPreview> {
  return summarize(await observeInstallation(root, captureConfig(newConfig), {}));
}

function captureConfig(input: unknown): unknown {
  if (input === undefined) return undefined;
  try { return capture(input); } catch { return refuse('INVALID_CONFIG'); }
}

function result(observation: Observed, acknowledged: boolean, created: string[], manifestHash: string): CoreInstallationResult {
  const {nativeDeferred, manualReview, warnings} = observation.plan;
  return Object.freeze({
    outcome: created.length ? 'installed' : 'unchanged', created: Object.freeze(created), manifestHash,
    nativeDeferred, manualReview, warnings, sharedReviewAcknowledged: acknowledged,
    completeInstallationVerified: false, nativeVerified: false, sourceFreshnessVerified: false,
  });
}

export async function installCore(root: string, newConfig?: unknown, reviewInput?: Review): Promise<CoreInstallationResult> {
  const config = captureConfig(newConfig);
  const review = captureReview(reviewInput);
  const observed = await observeInstallation(root, config, {});
  const preview = summarize(observed);
  if (preview.blockers.length) return refuse(...preview.blockers.map(issue => issue.code));
  if (review && review.fingerprint !== preview.reviewFingerprint) return refuse('INSTALL_REVIEW_MISMATCH');
  if (preview.execution === 'unchanged') {
    const fresh = await observeInstallation(root, config, {});
    if (fingerprint(fresh) !== preview.reviewFingerprint) return changed();
    return result(fresh, !!review, [], fresh.plan.manifest.currentHash!);
  }
  if (preview.execution === 'review_required' && (!review || observed.plan.manualReview.some(
    item => !['REVIEW_PROJECT_INSTRUCTIONS', 'REVIEW_IGNORE_BLOCK'].includes(item.code)))) {
    return refuse('INSTALL_REVIEW_REQUIRED');
  }
  const files: ManifestEntry[] = [];
  const bytes = new Map<string, Buffer>();
  for (const row of observed.plan.destinations) {
    if (row.group !== 'core' || row.action !== 'create') continue;
    const candidate = observed.candidates.get(row.path);
    if (!candidate || hashBytes(candidate) !== row.candidateHash) return changed();
    bytes.set(row.path, candidate);
    files.push({path: row.path, owner: row.owner, installed_hash: row.candidateHash});
  }
  const manifest = Buffer.from(serializeManifest({schema_version: 1, framework_version: observed.plan.frameworkVersion, files}));
  parseManifest(manifest);
  bytes.set(MANIFEST_PATH, manifest);
  if ([...bytes.values()].reduce((total, item) => total + item.length, 0) > 4 * 1024 * 1024) return refuse('INSTALL_OBSERVATION_LIMIT');
  const success = result(observed, !!review, [...bytes.keys()], hashBytes(manifest));
  if (Buffer.byteLength(JSON.stringify(success)) > 60 * 1024) return refuse('CLI_OUTPUT_LIMIT');

  const lock = await acquireInstallerLease(observed.root);
  const budget = new ObservationBudget(16);
  const inspect = installerSyncObserver(observed.root, lock);
  const gate = async () => {
    const current = await inspect();
    if (current.status !== 'clear' || current.stateHash !== observed.stateHash) return changed();
  };
  let publication: Publication | undefined;
  try {
    const locked = await observeInstallation(root, config, {lock, budget});
    if (fingerprint(locked, true) !== preview.reviewFingerprint || remnants(locked.facts!)) return changed();
    publication = new Publication(root, locked.facts!, budget, gate, () => locked.packageObserver!.verify());
    await publication.apply(bytes);
  } catch (error) {
    if (publication?.committed) return refuse('INSTALL_OUTCOME_UNCERTAIN');
    let restored = false;
    try { restored = publication ? await publication.rollback() : (await gate(), true); } catch { /* Leave lease in place. */ }
    if (!restored) return refuse('INSTALL_ROLLBACK_INCOMPLETE');
    try { await releaseSyncLock(lock); } catch { return refuse('INSTALL_LOCK_RELEASE_FAILED'); }
    const code = error instanceof InfrastructureError ? error.code : 'INSTALL_IO_FAILURE';
    return publication ? refuse(code, 'INSTALL_ROLLED_BACK') : refuse(code);
  }
  try { await releaseSyncLock(lock); }
  catch { return refuse('INSTALL_OUTCOME_UNCERTAIN', 'INSTALL_LOCK_RELEASE_FAILED'); }
  return success;
}
