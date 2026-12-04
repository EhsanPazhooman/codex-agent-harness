import { isWellFormedText } from '../contracts/identities';
import { assessInstallation } from '../installer/assessment';
import { InfrastructureError } from '../infrastructure/errors';
import { schemaRegistry } from '../validation/registry';
import type { CliResult } from '../types';
import { installationDiagnostic } from './init';
import { supportedRuntime } from './package';
import { failure, publishRead, success } from './results';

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
  const assessment = await assessInstallation(root);
  const warnings = [
    installationDiagnostic('NATIVE_BINDING_UNVERIFIED'),
    ...assessment.warnings.map(issue => installationDiagnostic(issue.code)),
    ...assessment.manualReview.map(issue => installationDiagnostic(issue.code)),
  ];
  const [first, ...rest] = [...new Set(assessment.blockers.map(issue => issue.code))].map(installationDiagnostic);
  if (first) return {ok: false as const, data: null, warnings, errors: [first, ...rest] as [typeof first, ...typeof rest]};
  return success({
    checks: {node: 'passed', runtime: process.versions.node, schema: 'passed', root: 'passed',
      sync: 'passed', config: assessment.configuration.state === 'existing' ? 'passed' : 'absent'},
    ...assessment,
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
