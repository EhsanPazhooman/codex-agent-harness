import { isDeepStrictEqual } from 'node:util';
import { isWellFormedText } from '../contracts/identities';
import { assessInstallation } from '../installer/assessment';
import { InfrastructureError } from '../infrastructure/errors';
import { migrationAvailability } from '../migration/assessment';
import { probeUpgradeStage } from '../sync/observation';
import { observeUpgrade } from '../upgrade/planner';
import { exactFacts } from '../upgrade/transaction';
import { schemaRegistry } from '../validation/registry';
import type { CliResult } from '../types';
import { installationDiagnostic } from './init';
import { supportedRuntime } from './package';
import { failure, publishRead, success } from './results';
import { versionDiagnostic } from './version-command';

function parseRoot(args: readonly string[]): string | null {
  const commandIndex = args[0] === '--json' ? 1 : 0;
  if (args.length > 5 || args[commandIndex] !== 'doctor') return null;
  const flags = new Set<string>(commandIndex ? ['--json'] : []);
  let root: string | null = null;
  for (let i = commandIndex + 1; i < args.length; i++) {
    const option = args[i];
    if (!['--root', '--json', '--installation'].includes(option) || flags.has(option)) return null;
    flags.add(option);
    if (option === '--root') {
      root = args[++i];
      if (!root || root.startsWith('-') || root.includes('\0') || !isWellFormedText(root) ||
          Buffer.byteLength(root) > 4096) return null;
    }
  }
  return flags.has('--installation') ? root : null;
}

async function doctor(root: string) {
  if (!supportedRuntime()) return failure('UNSUPPORTED_NODE_VERSION');
  schemaRegistry();
  const before = await observeUpgrade(root);
  const assessment = await assessInstallation(root);
  const warnings = [
    installationDiagnostic('NATIVE_BINDING_UNVERIFIED'),
    ...assessment.warnings.map(issue => installationDiagnostic(issue.code)),
    ...assessment.manualReview.map(issue => installationDiagnostic(issue.code)),
  ];
  const [first, ...rest] = [...new Set(assessment.blockers.map(issue => issue.code))].map(installationDiagnostic);
  if (first) {
    const compatibility = before.plan.compatibility?.code;
    if (compatibility && before.plan.blockers.some(issue => issue.code === compatibility) &&
        ![first, ...rest].some(issue => issue.code === compatibility)) rest.push(versionDiagnostic(compatibility));
    if (before.root && assessment.blockers.some(issue => issue.code === 'RECOVERY_REQUIRED')) {
      try {
        if ((await probeUpgradeStage(before.root)).stage) warnings.push(versionDiagnostic('UPGRADE_STAGING_PRESENT'));
      } catch { /* The ordinary guard's recovery-required diagnostic remains authoritative. */ }
    }
    return {ok: false as const, data: null, warnings, errors: [first, ...rest] as [typeof first, ...typeof rest]};
  }
  const after = await observeUpgrade(root);
  if (!isDeepStrictEqual(before.plan, after.plan) || !exactFacts(before.facts, after.facts) ||
      !exactFacts(before.packageFacts, after.packageFacts) || after.plan.state.sync !== 'clear' ||
      assessment.frameworkVersion !== after.plan.targetVersion || assessment.manifest.frameworkVersion !== after.plan.sourceVersion) {
    const issue = versionDiagnostic(after.plan.state.sync === 'locked' ? 'SYNC_LOCKED' :
      after.plan.state.sync === 'recovery_required' ? 'RECOVERY_REQUIRED' : 'INSTALL_OBSERVATION_CHANGED');
    return {ok: false as const, data: null, warnings, errors: [issue] as [typeof issue]};
  }
  return success({
    checks: {node: 'passed', runtime: process.versions.node, schema: 'passed', root: 'passed',
      sync: 'passed', config: assessment.configuration.state === 'existing' ? 'passed' : 'absent'},
    ...assessment,
    versions: migrationAvailability(after.plan),
  }, warnings);
}

export async function runInstallationDoctor(args: readonly string[]) {
  const root = parseRoot(args);
  type Data = NonNullable<Awaited<ReturnType<typeof doctor>>['data']>;
  let result: CliResult<Data>;
  try { result = root ? await doctor(root) : failure('INVALID_ARGUMENTS'); }
  catch (error) {
    const issue = installationDiagnostic(error instanceof InfrastructureError ? error.code : 'INTERNAL_ERROR');
    result = {ok: false, data: null, warnings: [], errors: [issue]};
  }
  return publishRead(result, args.includes('--json'), data => JSON.stringify(data, null, 2));
}
