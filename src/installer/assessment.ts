import { observeInstallation } from './planner';
import { remnants } from './publication';
import type { PlanDiagnostic } from './types';

/** Static assessment only. A packaged fixture command is never a production candidate. */
export async function assessInstallation(root: string) {
  const {plan, facts} = await observeInstallation(root, undefined, {});
  const uninstalled = plan.manifest.state === 'absent';
  const blockers: PlanDiagnostic[] = plan.blockers.filter(issue => !(uninstalled && issue.code === 'MISSING_CONFIG'));
  if (remnants(facts!)) blockers.push({code: 'INSTALL_STAGING_PRESENT'});
  const core = plan.destinations.filter(row => row.group === 'core');
  if (plan.manifest.state === 'current' && core.some(row => row.action === 'create')) {
    blockers.push({code: 'INSTALL_CORE_INCOMPLETE'});
  }
  const coreInstalled = plan.manifest.state === 'current' && !blockers.length;
  const native = plan.destinations.filter(row => row.group === 'native').map(row => {
    const fixture = row.path === '.codex/hooks.json';
    const integrity = row.installedHash && row.currentHash !== row.installedHash ?
      (row.currentHash ? 'changed' : 'missing_or_unreadable') :
      row.currentHash ? (row.installedHash ? 'matches_record' : 'unowned') :
        row.ownership === 'unknown' ? 'unknown' : 'absent';
    return {...row, candidateHash: fixture ? null : row.candidateHash,
      fixtureTemplateHash: fixture ? row.candidateHash : null, integrity};
  });
  for (const issue of plan.nativeDeferred) {
    if (['OWNERSHIP_CONFLICT', 'OWNED_FILE_CHANGED', 'MISSING_OWNED_FILE', 'UNSAFE_INSTALL_PATH'].includes(issue.code) ||
        (issue.code === 'PACKAGE_HASH_MISMATCH' && issue.path !== '.codex/hooks.json')) blockers.push(issue);
  }
  const nativeClaims = native.filter(row => row.installedHash).length;
  if (nativeClaims && nativeClaims !== native.length) blockers.push({code: 'NATIVE_PARTIAL_OWNERSHIP'});

  const listing = facts!.listings;
  const codexDirectory = listing.get('.codex');
  const rootHasCodex = listing.get('')?.has('.codex');
  const nativeConfig = codexDirectory?.has('config.toml') ? 'present' :
    codexDirectory || rootHasCodex === false ? 'absent' : 'unverified';
  const semanticContract = core.find(row => row.path === '.harness/semantic-contract.md')!;
  return {
    frameworkVersion: plan.frameworkVersion,
    manifest: plan.manifest,
    configuration: plan.configuration,
    syncState: plan.syncState,
    coreInstalled,
    installationState: uninstalled ? 'uninstalled' as const : coreInstalled ? 'core_installed' as const : 'incomplete' as const,
    core, native, nativeConfig, nativeConfigCoexistence: 'not_checked' as const,
    nativePackageDiagnostics: plan.nativeDeferred,
    compatibility: {version: null, hostProbe: 'not_checked' as const, launcher: 'blocked' as const,
      reason: 'NATIVE_BINDING_UNVERIFIED' as const},
    semanticContractMatchesPackage: semanticContract.currentHash !== null &&
      semanticContract.currentHash === semanticContract.candidateHash,
    blockers, manualReview: plan.manualReview, warnings: plan.warnings,
    analyzer: {supported: ['javascript', 'typescript', 'vue_sfc_structure'], readiness: 'not_checked' as const},
    completeInstallationVerified: false as const,
    nativeVerified: false as const,
    activation: 'not_checked' as const,
    sourceFreshnessVerified: false as const,
  };
}

export async function previewNativeInstallation(root: string) {
  const assessment = await assessInstallation(root);
  const blockers: PlanDiagnostic[] = [...assessment.blockers];
  if (!assessment.coreInstalled) blockers.push({code: 'NATIVE_CORE_REQUIRED'});
  if (assessment.nativeConfig !== 'absent') blockers.push({code: 'NATIVE_CONFIG_COEXISTENCE_UNVERIFIED'});
  blockers.push({code: assessment.compatibility.reason});
  return {...assessment, blockers, execution: 'blocked' as const, reviewFingerprint: null};
}
