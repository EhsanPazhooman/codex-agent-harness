import { isDeepStrictEqual } from 'node:util';
import { fail } from '../upgrade/journal';
import { COMPATIBILITY_REGISTRY } from '../upgrade/compatibility';
import { readReview } from '../upgrade/executor';
import { observeUpgrade } from '../upgrade/planner';
import { exactFacts } from '../upgrade/transaction';
import type { UpgradePlan, UpgradeReview } from '../upgrade/types';
import { resolveMigrationRoute } from './planner';

export function migrationAvailability(plan: UpgradePlan) {
  const {compatibility, manifest, sourceVersion, targetVersion} = plan;
  const {profiles, migrations} = COMPATIBILITY_REGISTRY;
  const source = profiles.find(row => row.id === compatibility?.sourceProfile);
  const target = profiles.find(row => row.id === compatibility?.targetProfile);
  const routes = source && target ? source.contracts.map((from, i) => {
    const to = target.contracts[i];
    const route = resolveMigrationRoute(migrations, from.domain, from.version, to.version);
    return {domain: from.domain, from, to, status: route.status, code: 'code' in route ? route.code : null};
  }) : [];
  const changed = routes.some(route => route.status !== 'unchanged');
  const availability = changed || plan.migration === 'required' ? 'required_unavailable' as const :
    plan.status === 'unchanged' && plan.migration === 'none_declared' ? 'none_declared' as const : 'unknown' as const;
  return {installedRelease: sourceVersion, packageRelease: targetVersion, manifestSchema: manifest.schemaVersion,
    compatibility, routes, availability, datasetValidationPerformed: false as const};
}

function migrationReport(plan: UpgradePlan) {
  const assessment = migrationAvailability(plan);
  return {...assessment, status: assessment.availability === 'none_declared' ? 'unchanged' as const : 'refused' as const,
    blockers: plan.blockers.length || assessment.availability === 'none_declared' ? plan.blockers :
      [{code: 'MIGRATION_EXECUTION_UNAVAILABLE'}],
    warnings: plan.warnings, reviewItems: plan.reviewItems, state: plan.state, reviewFingerprint: null,
    native: plan.native, nativeVerified: false as const, completeInstallationVerified: false as const};
}

/** Production assessment of declared profiles. The dataset remains uninspected. */
export async function planMigration(root: string) {
  return migrationReport((await observeUpgrade(root)).plan);
}

export async function applyMigration(root: string, input?: UpgradeReview) {
  const review = input === undefined ? undefined : readReview(input);
  const before = await observeUpgrade(root);
  const report = migrationReport(before.plan);
  if (report.status !== 'unchanged') return fail(...[...new Set(report.blockers.map(issue => issue.code))]);
  if (review) return fail('MIGRATION_REVIEW_NOT_APPLICABLE');
  const fresh = await observeUpgrade(root);
  if (!isDeepStrictEqual(before.plan, fresh.plan) || !exactFacts(before.facts, fresh.facts) ||
      !exactFacts(before.packageFacts, fresh.packageFacts) || !before.originalManifest?.equals(fresh.originalManifest!)) {
    return fail('UPGRADE_OBSERVATION_CHANGED');
  }
  return {outcome: 'unchanged' as const, ...report, sourceFreshnessVerified: false as const};
}
