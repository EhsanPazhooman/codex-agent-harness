export type ManifestOwner = 'framework' | 'shared';

export interface ManifestEntry {
  readonly path: string;
  readonly owner: ManifestOwner;
  readonly installed_hash: string;
}

export interface Manifest {
  readonly schema_version: 1;
  readonly framework_version: string;
  readonly files: readonly ManifestEntry[];
}

export interface AssetDestination {
  readonly path: string;
  readonly owner: ManifestOwner;
  readonly group: 'core' | 'native';
  readonly source: string | null;
}

export interface DestinationPlan extends AssetDestination {
  readonly ownership: ManifestOwner | 'unowned' | 'absent' | 'unknown';
  readonly currentHash: string | null;
  readonly installedHash: string | null;
  readonly candidateHash: string | null;
  readonly action: 'create' | 'keep' | 'preserve' | 'blocked' | 'deferred';
  readonly reason: string;
}

export interface PlanDiagnostic {
  readonly code: string;
  readonly path?: string;
}

export interface InstallationPlan {
  readonly frameworkVersion: string | null;
  readonly manifest: {
    readonly state: 'absent' | 'current' | 'upgrade_required' | 'package_unavailable' | 'unsupported' | 'invalid' | 'unreadable';
    readonly frameworkVersion: string | null;
    readonly currentHash: string | null;
    readonly action: 'create' | 'record_additions' | 'keep' | 'blocked';
  };
  readonly configuration: {
    readonly state: 'absent' | 'provided' | 'existing' | 'invalid' | 'unreadable';
    readonly emptyScope: boolean | null;
  };
  readonly syncState: 'clear' | 'locked' | 'recovery_required';
  readonly managedData: readonly { readonly path: string; readonly state: 'present' | 'absent' | 'unknown' }[];
  readonly destinations: readonly DestinationPlan[];
  readonly requiredDirectories: readonly string[];
  readonly blockers: readonly PlanDiagnostic[];
  readonly manualReview: readonly PlanDiagnostic[];
  readonly nativeDeferred: readonly PlanDiagnostic[];
  readonly warnings: readonly PlanDiagnostic[];
  readonly suggestedIgnoreBlock: string;
  readonly coreEligible: boolean;
  readonly completeInstallationVerified: false;
}
