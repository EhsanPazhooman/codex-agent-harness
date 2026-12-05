import type { ManifestOwner, PlanDiagnostic } from '../installer/types';
import type { CompatibilityDecision } from './compatibility';

export interface UpgradeResource {
  readonly path: string;
  readonly owner: ManifestOwner;
  readonly ownership: ManifestOwner | 'unowned' | 'absent' | 'unknown';
  readonly currentHash: string | null;
  readonly installedHash: string | null;
  readonly candidateHash: string | null;
  readonly action: 'keep' | 'replace' | 'preserve' | 'blocked' | 'deferred';
  readonly reason: string;
}

export interface UpgradePlan {
  readonly status: 'unchanged' | 'review_required' | 'refused';
  readonly sourceVersion: string | null;
  readonly targetVersion: string | null;
  readonly registry: {readonly id: string; readonly identity: string; readonly migrationRegistry: string};
  readonly compatibility: CompatibilityDecision | null;
  readonly manifest: {
    readonly state: 'absent' | 'invalid' | 'unsupported' | 'unreadable' | 'observed';
    readonly schemaVersion: number | null;
    readonly currentHash: string | null;
    readonly action: 'keep' | 'replace' | 'blocked';
    readonly candidateHash: string | null;
  };
  readonly resources: readonly UpgradeResource[];
  readonly blockers: readonly PlanDiagnostic[];
  readonly reviewItems: readonly PlanDiagnostic[];
  readonly warnings: readonly PlanDiagnostic[];
  readonly state: {
    readonly sync: 'clear' | 'locked' | 'recovery_required' | 'unverified';
    readonly hash: string | null;
    readonly installerRemnants: 'absent' | 'present' | 'unverified';
    readonly upgradeStaging: 'absent' | 'present' | 'unverified';
    readonly markers: readonly {readonly path: string; readonly state: 'present' | 'absent' | 'unverified'}[];
  };
  readonly migration: 'unknown' | 'none_declared' | 'required';
  readonly datasetValidation: 'not_performed';
  readonly native: 'NATIVE_DEFERRED';
  readonly nativeConfig: 'absent' | 'present' | 'unverified';
  readonly nativeVerified: false;
  readonly completeInstallationVerified: false;
  readonly reviewFingerprint: string | null;
}

export interface UpgradeReview {
  readonly fingerprint: string;
  readonly reason: string;
}

export interface UpgradeResult {
  readonly outcome: 'unchanged' | 'upgraded';
  readonly sourceVersion: string;
  readonly targetVersion: string;
  readonly replaced: readonly string[];
  readonly manifestHash: string;
  readonly reviewItems: UpgradePlan['reviewItems'];
  readonly warnings: UpgradePlan['warnings'];
  readonly nativeVerified: false;
  readonly completeInstallationVerified: false;
  readonly sourceFreshnessVerified: false;
  readonly datasetValidationPerformed: false;
}

export type UpgradeRecoveryAction = 'rollback' | 'finish';
export interface UpgradeRecoveryDecision extends UpgradeReview {
  readonly action: UpgradeRecoveryAction;
  readonly confirmQuiescent: true;
}

export interface UpgradeRecoveryReport {
  readonly status: 'none' | 'blocked' | 'rollback_available' | 'committed_cleanup_available';
  readonly actions: readonly UpgradeRecoveryAction[];
  readonly reviewFingerprint: string | null;
  readonly diagnostics: readonly PlanDiagnostic[];
  readonly confirmQuiescentRequired: boolean;
  readonly transaction: string | null;
  readonly journalHash: string | null;
  readonly entries: readonly {readonly path: string; readonly state: 'original' | 'published' | 'restored';
    readonly originalHash: string; readonly candidateHash: string; readonly backupHash: string}[];
}

export interface UpgradeRecoveryResult {
  readonly outcome: 'none' | 'rolled_back' | 'finished';
  readonly manifestHash: string | null;
  readonly transaction: string | null;
}
