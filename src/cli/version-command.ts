import { isWellFormedText } from '../contracts/identities';
import { InfrastructureError } from '../infrastructure/errors';
import { validReview } from '../installer/executor';
import { resolveInstallerRoot } from '../installer/observation';
import { applyMigration, planMigration } from '../migration';
import type { CliResult } from '../types';
import { applyUpgrade, inspectUpgradeRecovery, planUpgrade, recoverUpgrade, UpgradeRefusal,
  type UpgradeRecoveryDecision, type UpgradeReview } from '../upgrade';
import { installationDiagnostic } from './init';
import { supportedRuntime } from './package';
import { failure, publishRead, success } from './results';

type Command = {root: string} & (
  | {mode: 'update' | 'migrate'; preview: boolean; review?: UpgradeReview}
  | {mode: 'recover'; decision?: UpgradeRecoveryDecision});

function command(args: readonly string[]): Command | null {
  if (args.length > 12 || args.some(arg => typeof arg !== 'string' || !arg || arg.length > 4096 ||
    arg.includes('\0') || !isWellFormedText(arg) || Buffer.byteLength(arg) > 4096) ||
    args.reduce((size, arg) => size + Buffer.byteLength(arg), 0) > 8400) return null;
  const leading = args[0] === '--json';
  let index = leading ? 1 : 0;
  const verb = args[index++];
  if (verb !== 'update' && verb !== 'migrate') return null;
  const mode = verb === 'update' && args[index] === 'recover' ? (index++, 'recover') : verb;
  const values = new Set(['--root', '--review-fingerprint', '--reason', ...(mode === 'recover' ? ['--action'] : [])]);
  const switches = new Set(['--json', mode === 'recover' ? '--confirm-quiescent' : '--preview']);
  const flags = new Map<string, string>(leading ? [['--json', '']] : []);
  while (index < args.length) {
    const option = args[index++];
    if (flags.has(option) || (!values.has(option) && !switches.has(option))) return null;
    const value = values.has(option) ? args[index++] : '';
    if (values.has(option) && (!value || value.startsWith('--'))) return null;
    flags.set(option, value);
  }
  const root = flags.get('--root');
  if (!root || root.startsWith('-')) return null;
  const fingerprint = flags.get('--review-fingerprint');
  const reason = flags.get('--reason');
  const review = fingerprint && reason && validReview(fingerprint, reason) ? {fingerprint, reason} : undefined;
  if ((fingerprint !== undefined || reason !== undefined) && !review) return null;
  if (mode === 'recover') {
    const action = flags.get('--action');
    const confirm = flags.has('--confirm-quiescent');
    if (!review && action === undefined && !confirm) return {mode, root};
    if (!review || !confirm || (action !== 'rollback' && action !== 'finish')) return null;
    return {mode, root, decision: {...review, action, confirmQuiescent: true}};
  }
  const preview = flags.has('--preview');
  return preview && review ? null : {mode, root, preview, review};
}

const diagnosticMessages: Readonly<Record<string, string>> = {
  CORE_FILE_MISSING: 'A required installed Core resource is missing.',
  CONFIG_UNREADABLE: 'The installed configuration could not be verified.',
  DATA_MIGRATION_REQUIRED: 'The declared profiles require a migration. Release 0.1.0 provides no production migration binding.',
  DATA_MIGRATION_RECOVERY_UNAVAILABLE: 'Preserve the staging evidence for manual review. This release has no production data-migration recovery binding.',
  DISTINCT_BUILD_IDENTITY: 'The declared releases have different build identities.',
  INVALID_RELEASE_VERSION: 'A release identity is invalid.',
  INVALID_RESOURCE_ENCODING: 'An installed resource has invalid text encoding.',
  MANIFEST_CANDIDATE_INVALID: 'The prospective ownership record could not be verified.',
  MANIFEST_UNREADABLE: 'The installation Manifest could not be verified.',
  MIGRATION_EXECUTION_UNAVAILABLE: 'The declared transition has no production migration binding.',
  MIGRATION_REVIEW_NOT_APPLICABLE: 'The current data profile has no migration to review.',
  MISSING_MANIFEST: 'No installation Manifest is present.',
  NATIVE_DEFERRED: 'Native resources and activation remain deferred.',
  NATIVE_OWNERSHIP_CLAIM: 'The Manifest claims a Native resource whose ownership is unavailable for this operation.',
  NATIVE_PATH_UNVERIFIED: 'The Native destination could not be verified.',
  NATIVE_UNOWNED_CONFLICT: 'An unowned Native destination requires manual review.',
  PACKAGE_ASSET_HASH_MISMATCH: 'The package bytes differ from the observed asset hash.',
  PACKAGE_OBSERVATION_UNVERIFIED: 'The trusted package contents could not be verified.',
  RELEASE_DOWNGRADE: 'The installed release is newer than the trusted package.',
  SOURCE_RELEASE_UNKNOWN: 'The installed release is unrecognized.',
  TARGET_RELEASE_UNKNOWN: 'The trusted package release is unrecognized.',
  UNSUPPORTED_CONFIG_SCHEMA: 'The installed configuration schema is unsupported.',
  UPGRADE_EDGE_UNAVAILABLE: 'No registered Core upgrade connects the releases.',
  UPGRADE_OBSERVATION_CHANGED: 'The installation changed during observation. Obtain a fresh assessment.',
  UPGRADE_REVIEW_NOT_APPLICABLE: 'The current installation has no Core upgrade to review.',
  UPGRADE_REVIEW_REQUIRED: 'Review the current update preview before applying it.',
  UPGRADE_REVIEW_MISMATCH: 'The fingerprint differs from the current update preview.',
  UPGRADE_RECOVERY_REVIEW_MISMATCH: 'The fingerprint differs from the current recovery inspection.',
  UPGRADE_ACTION_UNAVAILABLE: 'The requested action is unavailable for the observed stage.',
  UPGRADE_OFFLINE_LEASE_RESOLUTION_REQUIRED: 'The original lease requires explicit offline review before recovery.',
  UPGRADE_STAGING_PRESENT: 'Inspect the existing stage with update recover.',
  UPGRADE_STAGING_UNVERIFIED: 'The upgrade staging marker could not be verified.',
};
const remaining = new Set([
  'ASSET_UNAVAILABLE', 'INSTALL_STAGING_UNVERIFIED', 'INVALID_COMPATIBILITY_REGISTRY',
  'INVALID_UPGRADE_RECOVERY_ADMISSION', 'INVALID_UPGRADE_RECOVERY_REVIEW', 'INVALID_UPGRADE_REVIEW',
  'UPGRADE_CLEANUP_UNCERTAIN', 'UPGRADE_CONTRACT_CHANGED', 'UPGRADE_CROSS_DEVICE_OR_UNPROVED',
  'UPGRADE_FINAL_VERIFICATION_FAILED', 'UPGRADE_IDENTITY_CHANGED', 'UPGRADE_IMAGE_LIMIT',
  'UPGRADE_IMAGE_UNAVAILABLE', 'UPGRADE_IO_FAILURE', 'UPGRADE_JOURNAL_CHANGED', 'UPGRADE_JOURNAL_INVALID',
  'UPGRADE_JOURNAL_UNAVAILABLE', 'UPGRADE_LEASE_UNAVAILABLE', 'UPGRADE_LINK_UNVERIFIED',
  'UPGRADE_LOCK_RELEASE_FAILED', 'UPGRADE_LOCK_UNPROVED', 'UPGRADE_MANIFEST_INVALID', 'UPGRADE_OUTCOME_UNCERTAIN',
  'UPGRADE_PACKAGE_CHANGED', 'UPGRADE_PATH_LIMIT', 'UPGRADE_PROGRESS_INVALID', 'UPGRADE_RECOVERY_IO_FAILURE',
  'UPGRADE_RECOVERY_LEASE_UNAVAILABLE', 'UPGRADE_RECOVERY_REQUIRED', 'UPGRADE_ROLLBACK_FAILED', 'UPGRADE_ROLLED_BACK',
  'UPGRADE_STAGE_CONTENTS', 'UPGRADE_STAGE_IMAGE_CHANGED', 'UPGRADE_TARGET_UNPROVED', 'UPGRADE_UNSAFE_PATH',
]);

export function versionDiagnostic(code: string) {
  if (Object.hasOwn(diagnosticMessages, code)) return {code, message: diagnosticMessages[code]};
  if (remaining.has(code)) return {code, message: 'Core upgrade or recovery requires review of verified evidence.'};
  return installationDiagnostic(code);
}

type Report = Awaited<ReturnType<typeof planUpgrade | typeof applyUpgrade | typeof planMigration |
  typeof applyMigration | typeof inspectUpgradeRecovery | typeof recoverUpgrade>>;

async function dispatch(parsed: Command): Promise<CliResult<Report>> {
  if (!supportedRuntime()) return failure('UNSUPPORTED_NODE_VERSION');
  let root: string;
  try { root = (await resolveInstallerRoot(parsed.root)).canonical; }
  catch { return failure('INVALID_PROJECT_ROOT'); }
  if (parsed.mode === 'recover') return success(await (parsed.decision ?
    recoverUpgrade(root, parsed.decision) : inspectUpgradeRecovery(root)));
  const result = await (parsed.mode === 'update' ?
    parsed.preview ? planUpgrade(root) : applyUpgrade(root, parsed.review) :
    parsed.preview ? planMigration(root) : applyMigration(root, parsed.review));
  const warnings = [...new Set([...result.warnings, ...result.reviewItems].map(issue => issue.code))].map(versionDiagnostic);
  return success(result, warnings);
}

function human(report: Report): string {
  if ('actions' in report) {
    if (report.status === 'none') return 'No Core upgrade recovery is pending.';
    if (report.status === 'blocked') return ['Recovery is blocked.', ...report.diagnostics.map(({code}) =>
      `${code} ${versionDiagnostic(code).message}`)].join('\n');
    return `Available Core recovery actions: ${report.actions.join(', ')}\nReview fingerprint: ${report.reviewFingerprint}`;
  }
  if ('status' in report) {
    if (report.status === 'refused') return ['The requested transition is unavailable.', ...report.blockers.map(({code}) =>
      `${code} ${versionDiagnostic(code).message}`)].join('\n');
    if (report.status === 'review_required') return `Review needed for Core resources.\nReview fingerprint: ${report.reviewFingerprint}`;
    return 'No changes. Dataset validation was not performed. Native resources remain deferred.';
  }
  const messages = {none: 'No Core upgrade recovery is pending.', unchanged: 'No changes.',
    upgraded: 'The reviewed Core upgrade completed.', rolled_back: 'The reviewed Core rollback completed.',
    finished: 'The reviewed Core recovery cleanup completed.'};
  return messages[report.outcome];
}

export async function runVersionCommand(args: readonly string[]) {
  let result: CliResult<Report>;
  try {
    const parsed = command(args);
    result = parsed ? await dispatch(parsed) : failure('INVALID_ARGUMENTS');
  } catch (error) {
    const codes = error instanceof UpgradeRefusal ? error.codes :
      error instanceof InfrastructureError ? [error.code] : ['INTERNAL_ERROR'];
    const [first, ...rest] = [...new Set(codes)].map(versionDiagnostic);
    result = {ok: false, data: null, warnings: [], errors: [first ?? versionDiagnostic('INTERNAL_ERROR'), ...rest]};
  }
  return publishRead(result, args.includes('--json'), human);
}
