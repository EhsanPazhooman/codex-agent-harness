
import { lstat, realpath } from 'node:fs/promises';
import { discoverProjectRoot, resolveProjectRoot, type ProjectRoot } from '../infrastructure/paths';
import { hashBytes } from '../infrastructure/hashing';
import { InfrastructureError } from '../infrastructure/errors';
import { prepareBootstrap, validateBootstrapCandidate, authorizeBootstrapCandidate } from '../bootstrap';
import * as sync from '../sync';
import { HARNESS, SNAPSHOT } from '../sync/paths';
import { TransactionBudget, TransactionFiles } from '../sync/transaction-fs';
import { clearState } from './managed';
import { readFailure } from './read-errors';
import { render, success } from './results';
import { readProposal } from './proposal-input';
import type { TransactionCommand } from './transaction-arguments';
import type { CliResult } from '../types';
import { activeCandidateBudget, withCandidateTransaction } from '../resources/transaction-admission';
import { usesExpandedReportEnvelope } from '../resources/policy';
import { completeReportBytes, completeReportSize, deliverCompleteReport } from './complete-report';

const limit = 17 * 1024 * 1024;
type Output = {stdout:string; stderr:string; ok:boolean};
type Work = Extract<TransactionCommand,{kind:'prepare' | 'apply'}>;
type Apply = Extract<TransactionCommand,{kind:'apply'}>;
type Proposal = Awaited<ReturnType<typeof readProposal>>;

function fail(code: string): never { throw new InfrastructureError(code,'Transaction command failed.'); }
function fingerprint(values: unknown[]): string { return hashBytes(Buffer.from(JSON.stringify(values))); }

export function transactionOutput<T>(result: CliResult<T>, json: boolean, summary: string): Output {
  const serialized = render(result,true,() => summary);
  if (Buffer.byteLength(serialized.stdout) > limit) fail('CLI_OUTPUT_LIMIT');
  return {...(json ? serialized : render(result,false,() => summary)),ok:result.ok};
}

async function rootIdentity(root: ProjectRoot) {
  try {
    const stat = await lstat(root.canonical,{bigint:true});
    if (stat.isDirectory() && !stat.isSymbolicLink() && await realpath(root.canonical) === root.canonical) return stat;
  } catch { /* Report root drift without pathname details. */ }
  return fail('PREPARATION_CHANGED');
}

async function requireSnapshot(root: ProjectRoot, identity: Awaited<ReturnType<typeof rootIdentity>>) {
  const files = new TransactionFiles(root,new TransactionBudget());
  await files.directory('',identity);
  await files.directory(HARNESS);
  if (!await files.discover(SNAPSHOT)) fail('BOOTSTRAP_REQUIRED');
  await files.verify();
}

export async function runTransaction(command: TransactionCommand, json: boolean): Promise<Output> {
  if (command.kind === 'index' && command.context && command.root) {
    try {
      const root = await resolveProjectRoot(command.root);
      return await withCandidateTransaction(root, command.context, 'index', () => executeTransaction(command, json),
        command.candidate === 'expanded' ? 'expanded-experiment' : 'standard');
    } catch (error) {
      return transactionOutput(readFailure(error), json, '');
    }
  }
  if ((command.kind === 'prepare' || command.kind === 'apply') && command.candidate && command.root) {
    try {
      const root = await resolveProjectRoot(command.root);
      return await withCandidateTransaction(root, command.context, command.mode, () => executeTransaction(command, json),
        command.candidate === 'expanded' ? 'expanded-experiment' : 'standard');
    } catch (error) {
      return transactionOutput(readFailure(error), json, '');
    }
  }
  return executeTransaction(command, json);
}

async function executeTransaction(command: TransactionCommand, json: boolean): Promise<Output> {
  const interrupts = new AbortController();
  const interrupt = () => interrupts.abort();
  process.on('SIGINT',interrupt);
  process.on('SIGTERM',interrupt);
  const checkSignal = () => { if (interrupts.signal.aborted) fail('INTERRUPTED'); };
  try {
    const proposal = command.kind === 'apply' ? await readProposal(process.stdin,interrupts.signal) : undefined;
    checkSignal();
    const root = command.root === undefined ? await discoverProjectRoot(process.cwd()) : await resolveProjectRoot(command.root);
    const identity = await rootIdentity(root);
    const rootBinding = [root.canonical,String(identity.dev),String(identity.ino)];
    async function boundary() {
      const current = await rootIdentity(root);
      if (current.dev !== identity.dev || current.ino !== identity.ino) fail('PREPARATION_CHANGED');
      checkSignal();
    }
    const publish = <T>(result: CliResult<T>, summary: string) => transactionOutput(result,json,summary);
    if (command.kind === 'recover') {
      const bootstrapMode = command.mode === 'bootstrap';
      const handle = bootstrapMode ? await sync.inspectBootstrapRecovery(root) : await sync.inspectIncrementalRecovery(root);
      const inspection = handle.report();
      await boundary();
      if (!inspection.actions.length) fail(inspection.diagnostics[0]?.code ?? 'RECOVERY_REQUIRED');
      const approvalFingerprint = fingerprint([inspection.journalVersion === 2 ? 'ip20-cli-recovery-v2' : 'ip13-cli-recovery-v1',
        command.mode,rootBinding,inspection.fingerprint]);
      if (!command.decision) return publish(success({
        mode:command.mode, approvalRequired:true, inspection, approvalFingerprint,
      },[{code:'RECOVERY_INSPECTION_ONLY',message:'Inspection performed no recovery. The caller must confirm quiescence.'}]),
      'Recovery inspection (' + command.mode + '). Actions: ' + inspection.actions.join(', ') +
      '. Review and explicitly approve ' + approvalFingerprint + '.');
      const {action,reason,context} = command.decision;
      if (command.decision.fingerprint !== approvalFingerprint) fail('APPROVAL_MISMATCH');
      if (!inspection.actions.includes(action)) fail('RECOVERY_ACTION_UNAVAILABLE');
      const decision = {action,reason,fingerprint:inspection.fingerprint,confirmQuiescent:true as const,
        ...(context ? {projectContext:context} : {})};
      const recovered = bootstrapMode
        ? await sync.recoverBootstrap(handle as sync.BootstrapRecoveryInspection,decision)
        : await sync.recoverIncrementalSync(handle as sync.SyncRecoveryInspection,decision);
      return publish(success({mode:command.mode,action,approvalFingerprint,...recovered},
        [{code:'RECOVERY_COMPLETED',message:'Recovery completed with the recorded outcome. A separate sync approval is required for synced status.'}]),
        'Recovery (' + command.mode + ', ' + action + ') finished with outcome ' + recovered.outcome +
        '. Baseline accepted: ' + recovered.baselineAccepted + '. Synced: ' + recovered.synced +
        '. Approval fingerprint: ' + approvalFingerprint + '.');
    }

    await clearState(root);
    await boundary();
    if (command.kind === 'index') {
      const index = await sync.rebuildDerivedIndex(root,identity);
      return publish(success(index,[{code:'SOURCE_FRESHNESS_NOT_CHECKED',message:'Source freshness was not checked.'}]),
        'Derived index (' + index.records + ' records) ' + (index.changed ? 'rebuilt.' : 'already current for the stored model.'));
    }
    const options = command.configPath ? {configPath:command.configPath} : undefined;
    async function preparation<T>(work: Work, report: T) {
      const result = success({mode:work.mode,approvalRequired:true,baselineAccepted:false,synced:false,
        lockHeld:false,preparation:report},[{code:'PREPARATION_ONLY',message:'This observation grants no approval. No lease remains held for review.'}]);
      if (work.reportFile) return reportDelivery(work.reportFile, result);
      const summary = 'Prepared ' + work.mode + ' observation. Submit the complete proposal to apply --preview for review.';
      if (work.candidate) {
        const bytes = completeReportBytes(result, limit);
        return {...(json ? {stdout:bytes.toString(),stderr:''} : render(result,false,() => summary)),ok:true};
      }
      return publish(result, summary);
    }
    async function reportDelivery(path: string, result: CliResult<unknown>) {
      const reportFile = await deliverCompleteReport(root, path, result);
      return publish(success({reportFile}, [{code:'COMPLETE_REPORT_FILE', message:'Read and verify the complete report file.'}]),
        'Complete report written to ' + reportFile.path + '. SHA-256 ' + reportFile.sha256 + '.');
    }
    async function receipt(work: Apply, input: Proposal, candidate: {fingerprint:string}) {
      const policy = activeCandidateBudget()?.policy;
      const approvalFingerprint = fingerprint(policy
        ? ['ip20-cli-apply-v2',2,policy.identity,work.mode,rootBinding,
          [work.context.project_id,work.context.branch],work.configPath ?? null,input.proposalSha256,work.status,candidate.fingerprint]
        : ['ip13-cli-apply-v1',work.mode,rootBinding,
        [work.context.project_id,work.context.branch],work.configPath ?? null,input.proposalSha256,work.status,candidate.fingerprint]);
      const result = success({schema_version:1,mode:work.mode,requestedStatus:work.status,
        approvalRequired:true,baselineAccepted:false,synced:false,lockHeld:false,
        proposalSha256:input.proposalSha256,coreFingerprint:candidate.fingerprint,approvalFingerprint,candidate},
      [{code:'PREVIEW_ONLY',message:'Review the candidate and replay the exact proposal bytes with explicit approval.'}]);
      if (work.reportFile) return {approvalFingerprint, output:await reportDelivery(work.reportFile, result)};
      if (work.approval && policy) {
        if (usesExpandedReportEnvelope(policy)) completeReportSize(result);
        else completeReportBytes(result);
        return {approvalFingerprint, output:undefined};
      }
      const output = policy
        ? {stdout:completeReportBytes(result, limit).toString(),stderr:'',ok:true}
        : transactionOutput(result,true,'');
      return {approvalFingerprint, output:json ? output : {...render(result,false,() =>
        'Preview (' + work.mode + ', ' + work.status + '). Approval fingerprint: ' + approvalFingerprint +
        '. Replay the exact proposal bytes with explicit approval. No baseline accepted.'),ok:true}};
    }
    if (command.mode === 'bootstrap') {
      const owner = await prepareBootstrap(root,command.context,options);
      await clearState(root);
      await boundary();
      if (command.kind === 'prepare') return preparation(command,owner.report());
      const candidate = await validateBootstrapCandidate(owner,proposal!.data);
      const report = candidate.report();
      const viewed = await receipt(command,proposal!,report);
      await clearState(root);
      await boundary();
      if (!command.approval) return viewed.output!;
      if (command.approval.fingerprint !== viewed.approvalFingerprint) fail('APPROVAL_MISMATCH');
      const approved = authorizeBootstrapCandidate(candidate,{fingerprint:report.fingerprint,reason:command.approval.reason});
      const applied = await sync.applyBootstrap(approved);
      return publish(success({mode:command.mode,approvalFingerprint:viewed.approvalFingerprint,...applied}),
        'Bootstrap applied with status ' + applied.status + '. Baseline accepted: ' + applied.baselineAccepted +
        '. Approval fingerprint: ' + viewed.approvalFingerprint + '.');
    }

    await requireSnapshot(root,identity);
    await boundary();
    const owner = await sync.prepareSync(root,command.context,options);
    let enteredApply = false;
    let output: Output;
    try {
      checkSignal();
      if (command.kind === 'prepare') output = await preparation(command,owner.report());
      else {
        const candidate = await sync.validateSyncCandidate(owner,proposal!.data as sync.SyncCandidateInput);
        const report = candidate.report();
        if (command.status === 'synced' && !report.syncedEligible) fail('SYNCED_INELIGIBLE');
        const viewed = await receipt(command,proposal!,report);
        await boundary();
        if (!command.approval) output = viewed.output!;
        else {
          if (command.approval.fingerprint !== viewed.approvalFingerprint) fail('APPROVAL_MISMATCH');
          const approval = sync.authorizeSyncCandidate(candidate,{fingerprint:report.fingerprint,
            reason:command.approval.reason,status:command.status});
          enteredApply = true;
          const applied = await sync.applySync(approval);
          output = publish(success({mode:command.mode,approvalFingerprint:viewed.approvalFingerprint,...applied}),
            'Incremental sync applied with status ' + applied.status + '. Baseline accepted: ' + applied.baselineAccepted +
            '. Synced: ' + applied.synced + '. Approval fingerprint: ' + viewed.approvalFingerprint + '.');
        }
      }
    } finally {
      if (!enteredApply) {
        if (sync.hasLocalSyncOwner(root)) {
          try { await sync.cancelSync(owner); } catch { fail('RECOVERY_REQUIRED'); }
        }
        await clearState(root);
      }
    }
    if (!enteredApply) await boundary();
    return output;
  } catch (error) {
    const result = readFailure(error);
    if (!result.ok && (command.kind === 'recover' || command.kind === 'apply' && command.approval ||
        command.kind === 'index' || result.errors.some(e => e.code === 'RECOVERY_REQUIRED'))) {
      result.warnings.push({code:'INSPECT_TRANSACTION_STATE',message:'Inspect the recorded state before retrying. Review recovery evidence offline when no safe action is available.'});
    }
    return transactionOutput(result,json,'');
  } finally {
    process.off('SIGINT',interrupt);
    process.off('SIGTERM',interrupt);
  }
}
