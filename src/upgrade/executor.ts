import { isDeepStrictEqual } from 'node:util';
import { validReview } from '../installer/executor';
import { MANIFEST_PATH } from '../installer/catalog';
import { abandonUpgradeLease, acquireUpgradeLease, releaseUpgradeLease } from '../sync';
import { capture } from '../sync/intake';
import { probeUpgradeStage } from '../sync/observation';
import type { CompatibilityRegistry } from './compatibility';
import { fail, UpgradeRefusal } from './journal';
import { actualSource, exactFacts, testSource, UpgradeTransaction, verifyReviewedObservation, type UpgradeSource } from './transaction';
import type { UpgradeRecoveryDecision, UpgradeResult, UpgradeReview } from './types';

export function readReview(input: unknown, recovery: true): UpgradeRecoveryDecision;
export function readReview(input: unknown, recovery?: false): UpgradeReview;
export function readReview(input: unknown, recovery = false): UpgradeReview | UpgradeRecoveryDecision {
  const code = recovery ? 'INVALID_UPGRADE_RECOVERY_REVIEW' : 'INVALID_UPGRADE_REVIEW';
  let value;
  try { value = capture(input) as Partial<UpgradeRecoveryDecision> | null; } catch { return fail(code); }
  if (!value || Object.keys(value).length !== (recovery ? 4 : 2) ||
      typeof value.fingerprint !== 'string' || typeof value.reason !== 'string' ||
      !validReview(value.fingerprint, value.reason) ||
      (recovery && (value.confirmQuiescent !== true || (value.action !== 'rollback' && value.action !== 'finish')))) {
    return fail(code);
  }
  const {fingerprint, reason} = value;
  return recovery ? Object.freeze({fingerprint, reason, action: value.action!, confirmQuiescent: true}) :
    Object.freeze({fingerprint, reason});
}

async function apply(source: UpgradeSource, input?: UpgradeReview): Promise<UpgradeResult> {
  const review = input === undefined ? undefined : readReview(input);
  const before = await source.observe();
  const {plan, root} = before;
  const {sourceVersion, targetVersion, warnings, reviewItems} = plan;
  if (plan.status === 'refused' || !root || !sourceVersion || !targetVersion) {
    return fail(...[...new Set(plan.blockers.map(issue => issue.code))]);
  }
  const base = {sourceVersion, targetVersion, warnings, reviewItems, nativeVerified: false as const,
    completeInstallationVerified: false as const, sourceFreshnessVerified: false as const, datasetValidationPerformed: false as const};
  if (plan.status === 'unchanged') {
    if (review) return fail('UPGRADE_REVIEW_NOT_APPLICABLE');
    const fresh = await source.observe();
    if (!isDeepStrictEqual(plan, fresh.plan) || !exactFacts(before.facts, fresh.facts) ||
        !exactFacts(before.packageFacts, fresh.packageFacts) || !before.originalManifest?.equals(fresh.originalManifest!)) {
      return fail('UPGRADE_OBSERVATION_CHANGED');
    }
    return Object.freeze({...base, outcome: 'unchanged', replaced: Object.freeze([]), manifestHash: plan.manifest.currentHash!});
  }
  if (!review) return fail('UPGRADE_REVIEW_REQUIRED');
  if (review.fingerprint !== plan.reviewFingerprint) return fail('UPGRADE_REVIEW_MISMATCH');
  let lock;
  try { lock = await acquireUpgradeLease(root); }
  catch { return fail('UPGRADE_LEASE_UNAVAILABLE'); }
  const transaction = new UpgradeTransaction(root, lock, source);
  let files: Awaited<ReturnType<UpgradeTransaction['stage']>> | undefined;
  let snapshot: Awaited<ReturnType<UpgradeTransaction['inspect']>> | undefined;
  let manifestStarted = false;
  let cleanupDone = false;
  try {
    const fresh = await transaction.observe();
    verifyReviewedObservation(before, fresh);
    files = await transaction.stage(fresh, review);
    snapshot = await transaction.inspect(files);
    if (snapshot.states.some(state => state !== 'original')) return fail('UPGRADE_TARGET_UNPROVED');
    snapshot = await transaction.progress(files, snapshot, 'applying');
    for (const [index, entry] of snapshot.journal.entries.entries()) {
      if (entry.path === MANIFEST_PATH) manifestStarted = true;
      snapshot = await transaction.replace(files, snapshot, index);
    }
    const final = await transaction.finish(files, snapshot, 'finish');
    cleanupDone = true;
    await releaseUpgradeLease(root, lock);
    return Object.freeze({...base, outcome: 'upgraded',
      replaced: Object.freeze(final.journal.entries.map(entry => entry.path)),
      manifestHash: final.journal.entries.at(-1)!.candidate.hash});
  } catch (error) {
    const detail = error instanceof UpgradeRefusal ? error.code : 'UPGRADE_IO_FAILURE';
    if (manifestStarted) {
      abandonUpgradeLease(root, lock);
      return fail('UPGRADE_OUTCOME_UNCERTAIN', cleanupDone ? 'UPGRADE_LOCK_RELEASE_FAILED' : detail);
    }
    if (files && snapshot) {
      let rolledBack = false;
      try {
        await transaction.finish(files, snapshot, 'rollback');
        rolledBack = true;
        await releaseUpgradeLease(root, lock);
      } catch {
        abandonUpgradeLease(root, lock);
        return fail('UPGRADE_RECOVERY_REQUIRED', rolledBack ? 'UPGRADE_LOCK_RELEASE_FAILED' : 'UPGRADE_ROLLBACK_FAILED', detail);
      }
      return fail(detail, 'UPGRADE_ROLLED_BACK');
    }
    try {
      if ((await probeUpgradeStage(root)).stage) {
        abandonUpgradeLease(root, lock);
        return fail('UPGRADE_RECOVERY_REQUIRED', detail);
      }
    } catch (error) {
      if (error instanceof UpgradeRefusal) throw error;
      abandonUpgradeLease(root, lock);
      return fail('UPGRADE_RECOVERY_REQUIRED', detail);
    }
    try { await releaseUpgradeLease(root, lock); }
    catch {
      abandonUpgradeLease(root, lock);
      return fail('UPGRADE_RECOVERY_REQUIRED', 'UPGRADE_LOCK_RELEASE_FAILED', detail);
    }
    return fail(detail);
  }
}

export const applyUpgrade = (root: string, review?: UpgradeReview): Promise<UpgradeResult> => apply(actualSource(root), review);

/** Internal disposable-fixture entry point. Production always selects the real package. */
export function applyUpgradeFixture(root: string, directory: string, registry: CompatibilityRegistry,
  review?: UpgradeReview): Promise<UpgradeResult> {
  return apply(testSource(root, directory, registry), review);
}
