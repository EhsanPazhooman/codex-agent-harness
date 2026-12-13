
import { isWellFormedText } from '../contracts/identities';
import type { ProjectContext } from '../contracts/snapshot';
import { normalizeRelative } from '../infrastructure/paths';
import { validateProjectContext } from '../source/snapshot';
import { InfrastructureError } from '../infrastructure/errors';
import { profileFlags, selectCandidate, type SelectedCandidate } from './resource-profile';

type Mode = 'bootstrap' | 'incremental';
type Status = 'pending' | 'synced';
type Approval = {fingerprint: string; reason: string};
type Action = 'rollback' | 'finish' | 'cleanup';
type Scope = {root?: string};
export type TransactionCommand = Scope & (
  {kind:'index'; context?:ProjectContext; candidate?:SelectedCandidate} |
  {kind:'recover'; mode:Mode; decision?: Approval & {action:Action; context?:ProjectContext}} |
  {kind:'prepare'; mode:Mode; context:ProjectContext; configPath?:string; candidate?:SelectedCandidate; reportFile?:string} |
  {kind:'apply'; mode:Mode; status:Status; context:ProjectContext; configPath?:string; approval?:Approval; candidate?:SelectedCandidate; reportFile?:string}
);

export function parseTransactionArguments(argv: readonly string[]): TransactionCommand | 'approval-required' | null {
  if (argv.length > 32) return null;
  let bytes = 0;
  for (const token of argv) {
    if (!token || token.length > 4096 || /[\x00-\x1f\x7f-\x9f]/.test(token) || !isWellFormedText(token)) return null;
    const size = Buffer.byteLength(token);
    bytes += size;
    if (size > 4096 || bytes > 48 * 1024) return null;
  }
  const tokens = [...argv];
  const json = tokens.indexOf('--json');
  if (json >= 0) {
    const previous = tokens[json - 1];
    if (json !== tokens.lastIndexOf('--json') ||
        (json === 1 && (previous === 'bootstrap' || previous === 'sync')) ||
        (previous?.startsWith('--') && !['--preview','--confirm-quiescent','--candidate','--expanded-candidate'].includes(previous))) return null;
    tokens.splice(json, 1);
  }
  const name = tokens.shift();
  const sub = name === 'index' ? 'index' : tokens.shift();
  const flags = new Map<string,string>();
  while (tokens.length) {
    const flag = tokens.shift()!;
    if (!/^--[a-z-]+$/.test(flag) || flags.has(flag)) return null;
    const value = ['--preview','--confirm-quiescent','--candidate','--expanded-candidate'].includes(flag) ? '' : tokens.shift();
    if (value === undefined || value.startsWith('-')) return null;
    flags.set(flag,value);
  }
  const root = flags.get('--root');
  const only = (...keys: string[]) => [...flags.keys()].every(flag => flag === '--root' || keys.includes(flag));
  const mode = name === 'bootstrap' ? 'bootstrap' : 'incremental';
  const id = flags.get('--project-id');
  const branch = flags.get('--branch');
  const fingerprint = flags.get('--fingerprint');
  const reason = flags.get('--reason');
  const approval = fingerprint && /^sha256:[0-9a-f]{64}$/.test(fingerprint) && reason?.trim() ? {fingerprint,reason} : undefined;

  function context(): ProjectContext {
    return validateProjectContext({project_id:id,branch:branch ?? null});
  }
  try {
    if (!flags.has('--resource-profile') && flags.has('--candidate') && flags.has('--expanded-candidate')) return null;
    if (name === 'index') {
      const candidate = selectCandidate(flags);
      if (!candidate && only('--resource-profile')) return {kind:'index',root};
      return root && candidate && only(...profileFlags,'--project-id','--branch')
        ? {kind:'index',root,context:context(),candidate} : null;
    }
    if (name === 'sync' && sub === 'recover') {
      const mode = flags.get('--mode');
      if (mode !== 'bootstrap' && mode !== 'incremental') return null;
      if (only('--mode')) return {kind:'recover',mode,root};
      const action = flags.get('--action');
      if (action !== 'finish' && action !== 'cleanup' && action !== 'rollback') return null;
      const contextFlags = action === 'finish' ? ['--project-id','--branch'] : [];
      if (!approval || !flags.has('--confirm-quiescent') ||
          !only('--mode','--action','--confirm-quiescent','--fingerprint','--reason',...contextFlags)) return null;
      return {kind:'recover',mode,root,decision:{...approval,action,context:action === 'finish' ? context() : undefined}};
    }
    const candidate = selectCandidate(flags);
    if (candidate && !root) return null;
    const common = ['--project-id','--branch','--config-path',...profileFlags];
    const reportFile = flags.get('--report-file');
    if (reportFile !== undefined && !candidate) return null;
    const configPath = flags.get('--config-path');
    if (configPath && (normalizeRelative(configPath) !== configPath ||
        !['tsconfig.json','jsconfig.json'].includes(configPath.split('/').pop()!) ||
        configPath.toLowerCase().split('/').includes('node_modules'))) return null;
    if (sub === 'prepare' && only(...common,'--report-file')) return {kind:'prepare',mode,root,context:context(),configPath,
      ...(candidate ? {candidate} : {}), ...(reportFile ? {reportFile} : {})};
    if (sub !== 'apply') return null;
    const preview = flags.has('--preview');
    if (mode === 'incremental') common.push('--status');
    if (!only(...common,...(preview ? ['--preview','--report-file'] : ['--fingerprint','--reason']))) return null;
    const status = mode === 'bootstrap' ? 'pending' : flags.get('--status');
    if (status !== 'pending' && status !== 'synced') return null;
    const declared = context();
    if (!preview && !approval) return !fingerprint && !flags.has('--reason') ? 'approval-required' : null;
    return {kind:'apply',mode,root,context:declared,configPath,status,approval,
      ...(candidate ? {candidate} : {}), ...(reportFile ? {reportFile} : {})};
  } catch (error) {
    if (error instanceof InfrastructureError && ['INVALID_RESOURCE_PROFILE','RESOURCE_PROFILE_CONFLICT'].includes(error.code)) throw error;
    return null;
  }
}
