import { discoverProjectRoot, resolveProjectRoot } from '../infrastructure/paths';
import type { SyncInspection, SyncState } from '../sync';
import type { CliResult, Diagnostic } from '../types';
import { supportedRuntime } from './package';
import { failure, success } from './results';

export interface StatusData {
  status: 'clear';
  readable: true;
  state: SyncState | null;
}

const deferredChecks = ['codex_compatibility', 'installed_manifest_ownership',
  'installed_semantic_contract', 'analyzer_readiness'] as const;

export interface DoctorData {
  checks: Record<'node' | 'schema' | 'root' | 'sync' | 'config', 'passed'>;
  not_checked: typeof deferredChecks;
}

function gate(inspection: SyncInspection): CliResult<StatusData> {
  if (inspection.status === 'clear' && inspection.readable) {
    return success({ status: 'clear', readable: true, state: inspection.state });
  }
  // The inspector supplies bounded diagnostics with fixed messages and no target details.
  const [first, ...rest] = inspection.diagnostics;
  if (!first) return failure(inspection.status === 'locked' ? 'SYNC_LOCKED' : 'RECOVERY_REQUIRED');
  return { ok: false, data: null, warnings: [], errors: [first, ...rest] };
}

export async function inspectProject(command: 'status' | 'doctor', directory?: string): Promise<CliResult<StatusData | DoctorData>> {
  if (command === 'doctor') {
    if (!supportedRuntime()) return failure('UNSUPPORTED_NODE_VERSION');
    const { schemaRegistry }: typeof import('../validation/registry') = require('../validation/registry');
    schemaRegistry();
  }

  const root = directory === undefined
    ? await discoverProjectRoot(process.cwd())
    : await resolveProjectRoot(directory);
  const { inspectSyncState }: typeof import('../sync') = require('../sync');
  const initial = gate(await inspectSyncState(root));
  if (!initial.ok || command === 'status') return initial;

  const { loadConfig }: typeof import('../config/loader') = require('../config/loader');
  await loadConfig(root);
  const final = gate(await inspectSyncState(root));
  if (!final.ok) return final;

  const warnings: Diagnostic[] = [
    { code: 'DEFERRED_CHECKS', message: 'Codex compatibility, installed manifest and ownership, installed semantic contract, and analyzer readiness were not checked.' },
    { code: 'SOURCE_FRESHNESS_NOT_CHECKED', message: 'Source freshness was not checked.' },
  ];
  if (final.data.state === null) {
    warnings.push({ code: 'NO_RECORDED_SYNC_STATE', message: 'No recorded sync state was observed.' });
  }
  return success({
    checks: { node: 'passed', schema: 'passed', root: 'passed', sync: 'passed', config: 'passed' },
    not_checked: deferredChecks,
  }, warnings);
}
