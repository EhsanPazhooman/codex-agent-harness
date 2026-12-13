import { posix } from 'node:path';
import { lstat } from 'node:fs/promises';
import { isDeepStrictEqual } from 'node:util';
import { buildSyncObservation, prepareBootstrap, type BootstrapPreparation, type BootstrapOptions } from '../bootstrap';
import { exact } from '../bootstrap/intake';
import type { ProjectContext } from '../contracts/snapshot';
import { workRefused } from '../context/selection-work';
import { validateDatabaseIntegrity } from '../database/integrity';
import { validateGraphReferences } from '../graph/validation';
import { InfrastructureError } from '../infrastructure/errors';
import { hashBytes } from '../infrastructure/hashing';
import { preflightLaboratoryYaml } from '../infrastructure/yaml-preflight';
import { normalizeRelative, type ProjectRoot } from '../infrastructure/paths';
import type { SourceComparison } from '../source/comparison';
import { calculateSourceCoverage } from '../source/coverage';
import { validateProjectContext } from '../source/snapshot';
import { validateGraphDocument } from '../validation/validator';
import { verifyManagedArtifacts } from './bootstrap-transaction';
import type { RecoveryPlan } from './contracts';
import { capture, captureRootInput, guardPrototypes, invalid, limit } from './intake';
import { acceptanceOrder, checkedEnvelope, effectiveEntries, unchanged, type IncrementalEnvelope } from './incremental-envelope';
import { afterProved, clearIncrementalStage, incrementalImages, incrementalState, proveLinkCapability, publishEntry, verifyMarker } from './incremental-journal';
import { discoverSlots, incrementalFramework, incrementalTargets, originalImages, verifyOriginals } from './incremental-layout';
import { captureCandidate, captureDecision, compareText, evaluateProposal, impactCandidates, proposedBytes, reportBytes, checkReportSize,
  validateRecordSet, type SyncApprovalDecision, type SyncCandidateInput, type SyncReviewMetadata } from './incremental-model';
import { observeIncrementalSource, recheckIncrementalSource, type IncrementalSourceProof } from './incremental-source';
import { checkLock, publishState } from './journal';
import { localIdentity, sameIdentity, uncertain } from './observation';
import { BOOTSTRAP_DIRECTORIES, HARNESS, INVENTORY, PLAN, SNAPSHOT, STATE, STAGING, managedArtifact, parentOf } from './paths';
import { INDEX, NEW, NEXT, OLD, PROBE, PROBE_LINK, RECOVERY_LOCK, WITNESS, TransactionBudget, TransactionFiles,
  oldSlot, slot } from './transaction-fs';
import { abandonIncrementalLease, acquireIncrementalLease, readIncrementalLease, releaseSyncLock, type SyncLock } from './index';
import { activeCandidateBudget, assertCandidateBinding } from '../resources/transaction-admission';
import type { OperationBudget } from '../resources/budget';
import { candidateRecoveryPolicy, isExpandedCandidatePolicy, ResourceLimitError, usesBoundedArtifact, usesExpandedReportEnvelope } from '../resources/policy';
import { admitV2Transaction, candidatePhase, checkV2RecoveryLayout, measureWork, recordCandidatePhase, type WorkSample } from './transaction-admission';

export function checkTerminalReader(images: ReadonlyMap<string, Buffer>, budget: OperationBudget, model: WorkSample): void {
  const standard = candidateRecoveryPolicy();
  // Once cleanup removes the journal, the guarded file sizes are the only
  // discriminator. Otherwise the surviving model must fit the Standard parser.
  if ([...images.values()].some(body => body.length > standard.limits['storage.transaction_image.bytes'])) return;
  const reader = budget.withPolicy('artifact.parse', standard);
  // Journal-free inspection and its leased re-observation each validate the
  // surviving model. The expanded graph allowance cannot fund either pass.
  budget.checkCeiling('graph.merged_edges', standard.limits['graph.merged_edges'],
    2 * (model.get('graph.merged_edges') ?? 0), 'exact', 'SYNC_LIMIT', 'Standard terminal recovery graph work.');
  for (const [path, body] of images) {
    const artifact = managedArtifact(path);
    if (usesBoundedArtifact(standard, artifact)) preflightLaboratoryYaml(body.toString('utf8'), artifact, reader);
  }
}

declare const preparationBrand: unique symbol;
declare const candidateBrand: unique symbol;
declare const approvalBrand: unique symbol;
export interface SyncPreparation {
  readonly [preparationBrand]: true;
  report(): SyncPreparationReport;
}
export interface SyncCandidate {
  readonly [candidateBrand]: true;
  report(): SyncCandidateReport;
}
export interface ApprovedSyncCandidate {
  readonly [approvalBrand]: true;
  plan(): {fingerprint: string; decision: SyncApprovalDecision; review: SyncReviewMetadata; entries: RecoveryPlan['entries']; invalidatesIndex: boolean};
}

type Original = Awaited<ReturnType<typeof originalImages>>;
type Observed = ReturnType<BootstrapPreparation['report']>;
export interface SyncPreparationReport {
  projectContext: ProjectContext;
  configHash: string;
  inventory: Observed['inventory'];
  baseline: Original['model']['snapshot'];
  records: Original['model']['records'];
  semanticGraph: Original['model']['semantic'];
  previousStructuralGraph: Observed['structuralGraph'];
  structuralGraph: Observed['structuralGraph'];
  analyzerSummary: Observed['observationSummary'];
  analyzerGaps: {files: Observed['analysis']['files']; issues: Observed['inventory']['issues']};
  comparison: SourceComparison;
  coverage: ReturnType<typeof calculateSourceCoverage>;
  impact: ReturnType<typeof impactCandidates>;
  originals: {path: string; sha256: string; size_bytes: number}[];
  historicalState: Original['state'];
}
export interface SyncCandidateReport extends ReturnType<typeof evaluateProposal> {
  fingerprint: string;
  projectContext: ProjectContext;
  invalidatesIndex: boolean;
  entries: RecoveryPlan['entries'];
  resourcePolicy?: {identity: string; journalVersion: 2};
  review?: SyncReviewMetadata;
}
export interface SyncApplyResult {
  transaction_id: string;
  plan_hash: string;
  approval_fingerprint: string;
  project_context: ProjectContext;
  phase: 'completed';
  outcome: 'committed';
  status: 'pending' | 'synced';
  baselineAccepted: true;
  synced: boolean;
}

interface Session {
  capacity?: OperationBudget;
  oldModelWork?: WorkSample;
  leasedSince: number;
  lock: SyncLock;
  fs: TransactionFiles;
  preparation: BootstrapPreparation;
  observe: Observed;
  old: Original;
  source: IncrementalSourceProof;
  busy: boolean;
  stopped: boolean;
}
interface Proposal {
  session: Session;
  report: SyncCandidateReport;
  bytes: Map<string, Buffer>;
  review: SyncReviewMetadata;
  reviewWork?: WorkSample;
}
const preparations = new WeakMap<SyncPreparation, Session>();
const candidates = new WeakMap<SyncCandidate, Proposal>();
const approvals = new WeakMap<ApprovedSyncCandidate, {proposal: Proposal; decision: SyncApprovalDecision}>();

function failure(error: unknown): never {
  if (error === workRefused) return limit('Evidence evaluation work.');
  if (error instanceof ResourceLimitError) throw error;
  if (error instanceof InfrastructureError &&
      ['BOOTSTRAP_LIMIT', 'BOOTSTRAP_REQUIRED', 'INVALID_CONTRACT', 'INVALID_PROJECT_ROOT', 'NOT_PERSISTABLE',
        'PREPARATION_CHANGED', 'RECOVERY_REQUIRED', 'SYNC_LIMIT', 'SYNC_LOCKED', 'YAML_LIMIT'].includes(error.code)) throw error;
  return uncertain();
}

function settings(input: unknown): BootstrapOptions | undefined {
  if (input === undefined) return undefined;
  const taken = capture(input);
  const option = exact(taken, taken && Object.hasOwn(taken, 'configPath') ? ['configPath'] : []);
  if (!Object.hasOwn(option, 'configPath')) return {};
  const path = option.configPath;
  if (typeof path !== 'string' || path.length > 4096 || Buffer.byteLength(path) > 4096 || normalizeRelative(path) !== path ||
      !['tsconfig.json', 'jsconfig.json'].includes(posix.basename(path)) ||
      path.split('/').some(part => part.toLowerCase() === 'node_modules')) return invalid();
  return {configPath: path};
}

async function finishSession(session: Session, safe: boolean): Promise<void> {
  session.stopped = true;
  if (!safe) {
    abandonIncrementalLease(session.lock);
    if (session.capacity) recordCandidatePhase('sync.lease', session.leasedSince);
    return;
  }
  try { await releaseSyncLock(session.lock); }
  catch { abandonIncrementalLease(session.lock); return uncertain(); }
  finally { if (session.capacity) recordCandidatePhase('sync.lease', session.leasedSince); }
}

export async function prepareSync(input: ProjectRoot, inputContext: ProjectContext, options?: BootstrapOptions): Promise<SyncPreparation> {
  const root = captureRootInput(input);
  const context = validateProjectContext(capture(inputContext));
  const opts = settings(options);
  const capacity = activeCandidateBudget();
  if (capacity) assertCandidateBinding(root, context, await lstat(root.canonical, {bigint: true}), 'incremental');
  const lock = await acquireIncrementalLease(root);
  const leasedSince = performance.now();
  const fs = new TransactionFiles(root, new TransactionBudget(), true);
  if (capacity) fs.enableV2();
  try {
    const lease = readIncrementalLease(lock);
    if (capacity) assertCandidateBinding(root, context, lease.rootStat, 'incremental');
    await incrementalFramework(fs, lease.rootStat);
    if ([PLAN, NEXT, RECOVERY_LOCK, OLD, NEW, WITNESS].some(path => fs.fact(path)) ||
        !fs.fact(HARNESS) || !sameIdentity(lease.harnessStat, fs.fact(HARNESS)!)) return uncertain();
    await checkLock(fs, lease);
    if (!await fs.discover(SNAPSHOT)) throw new InfrastructureError('BOOTSTRAP_REQUIRED', 'An accepted source snapshot is required.');
    const paths = await incrementalTargets(fs);
    const measureOldModel = capacity && measureWork(capacity);
    const old = await candidatePhase('sync.managed.load_validate', () => originalImages(fs, paths));
    const oldModelWork = measureOldModel?.();
    if (context.project_id !== old.model.snapshot.project_context.project_id) return invalid();
    await fs.verify();
    const preparation = await candidatePhase('sync.prepare.source_and_analysis', () => prepareBootstrap(root, context, opts));
    const observe = preparation.report();
    const source = await candidatePhase('sync.prepare.source_comparison', () => observeIncrementalSource(fs, {
      baseline: old.model.snapshot, projectContext: context, inventory: observe.inventory, configHash: observe.configHash,
    }));
    if (!capacity) await recheckIncrementalSource(fs, source);
    await verifyOriginals(fs, old.originals);
    const {comparison} = source;
    const report: SyncPreparationReport = {
      projectContext: context, configHash: observe.configHash, inventory: observe.inventory, baseline: old.model.snapshot,
      records: old.model.records, semanticGraph: old.model.semantic, previousStructuralGraph: old.model.structural,
      structuralGraph: observe.structuralGraph, analyzerSummary: observe.observationSummary,
      analyzerGaps: {files: observe.analysis.files.filter(file => file.status !== 'parsed'), issues: observe.inventory.issues},
      historicalState: old.state, comparison, coverage: calculateSourceCoverage(observe.inventory, context, old.model.snapshot),
      impact: impactCandidates(old.model, {structural: observe.structuralGraph, semantic: {schema_version: 1, edges: []}, records: []},
        comparison, observe.inventory),
      originals: [...old.originals].map(([path, item]) => ({path, ...item.image})),
    };
    const expandedReports = capacity && usesExpandedReportEnvelope(capacity.policy);
    if (!expandedReports) checkReportSize(report);
    const owner = Object.freeze({report: () => {
      // Apply and Preview use the owned observation directly. Only Prepare
      // delivers this report and needs to size it before producing a copy.
      if (expandedReports) checkReportSize(report, capacity);
      return structuredClone(report);
    }}) as SyncPreparation;
    preparations.set(owner, {capacity, oldModelWork, leasedSince, lock, fs, preparation, observe, old, source, busy: false, stopped: false});
    return owner;
  } catch (error) {
    try { await releaseSyncLock(lock); }
    catch { abandonIncrementalLease(lock); return uncertain(); }
    return failure(error);
  }
}

export async function cancelSync(preparation: SyncPreparation): Promise<void> {
  const session = preparations.get(preparation);
  if (!session || session.busy || session.stopped || session.capacity !== activeCandidateBudget()) return invalid();
  session.busy = true;
  await finishSession(session, true);
}

export async function validateSyncCandidate(preparation: SyncPreparation, input: SyncCandidateInput): Promise<SyncCandidate> {
  const session = preparations.get(preparation);
  if (!session || session.busy || session.stopped || session.capacity !== activeCandidateBudget()) return invalid();
  const proposed = captureCandidate(input);
  session.busy = true;
  let observed = false;
  try {
    const {old, observe, fs} = session;
    const records = validateRecordSet(proposed.records);
    const semantic = validateGraphDocument(proposed.semanticGraph, 'semantic_review');
    const built = await candidatePhase('sync.candidate.graph_knowledge', () => buildSyncObservation(session.preparation, records, semantic));
    const validated = validateGraphReferences(semantic, 'semantic_review', built.nodes);
    if (!validated.ok || !validateDatabaseIntegrity(built.graph).ok) return invalid();
    const graph = validated.graph.document();
    graph.edges.sort((a, b) => compareText(a.from, b.from) || compareText(a.relation, b.relation) || compareText(a.to, b.to));
    const {reviews, recordRemovals, requirementChanges, rereviewReason} = proposed;
    const review: SyncReviewMetadata = {
      reviews, recordRemovals, requirementChanges,
      ...(rereviewReason === undefined ? {} : {rereviewReason}),
    };
    const oldHashes = new Map([...old.originals].map(([path, original]) => [path, original.image.sha256]));
    const measureReview = session.capacity && measureWork(session.capacity);
    const facts = await candidatePhase('sync.candidate.evidence_lifecycle', () => evaluateProposal(old.model, oldHashes, records, graph, observe.structuralGraph, built.nodes,
      observe.inventory, observe.projectContext, review, session.source.comparison));
    reviews.sort((a, b) => compareText(a.path, b.path));
    for (const review of reviews) review.review_levels.sort(compareText);
    recordRemovals.sort((a, b) => compareText(a.path, b.path));
    requirementChanges.sort((a, b) => compareText(a.id, b.id));
    for (const change of requirementChanges) change.decisions.sort((a, b) => compareText(a.kind, b.kind));
    const bytes = await candidatePhase('sync.candidate.serialize', () => proposedBytes(old.raw, old.model, {records, semantic: graph, structural: observe.structuralGraph,
      inventory: observe.inventory, snapshot: facts.snapshot, coverage: facts.projectedCoverage}));
    const reviewWork = measureReview?.();
    const paths = [...new Set([...old.raw.keys(), ...bytes.keys()])].sort(acceptanceOrder);
    const entries = paths.map(path => {
      const body = bytes.get(path);
      return {path, before: old.originals.get(path)?.image ?? null,
        after: body ? {sha256: fs.budget.hash(body), size_bytes: body.length} : null};
    });
    const report = {...facts, projectContext: observe.projectContext, entries, invalidatesIndex: old.originals.has(INDEX),
      ...(session.capacity ? {resourcePolicy: {identity:session.capacity.policy.identity, journalVersion:2 as const}, review} : {})};
    const binding = {report, review, config: observe.configHash, original: [...old.originals],
      previousContext: old.model.snapshot.project_context, historical: old.historical,
      root: localIdentity(fs.fact('')!), scaffold: BOOTSTRAP_DIRECTORIES.map(path => localIdentity(fs.fact(path)!)),
      comparison: session.source.comparison, inventory: observe.inventory};
    const fingerprint = await candidatePhase('sync.candidate.fingerprint', () => hashBytes(reportBytes(session.capacity ? ['ip20-sync-candidate-v2', binding] : binding)));
    observed = true;
    await verifyOriginals(fs, old.originals);
    await recheckIncrementalSource(fs, session.source);
    const complete = {...report, fingerprint};
    const owner = Object.freeze({report: () => structuredClone(complete)}) as SyncCandidate;
    candidates.set(owner, {session, report: complete, bytes, review, reviewWork});
    return owner;
  } catch (error) {
    if (observed) await finishSession(session, true);
    return failure(error);
  } finally { session.busy = false; }
}

export function authorizeSyncCandidate(candidate: SyncCandidate, input: SyncApprovalDecision): ApprovedSyncCandidate {
  const proposal = candidates.get(candidate);
  if (!proposal || proposal.session.busy || proposal.session.stopped || proposal.session.capacity !== activeCandidateBudget()) return invalid();
  const decision = captureDecision(input);
  if (decision.fingerprint !== proposal.report.fingerprint ||
      (decision.status === 'synced' && !proposal.report.syncedEligible)) return invalid();
  const owner = Object.freeze({plan: () => structuredClone({
    fingerprint: proposal.report.fingerprint, decision, review: proposal.review,
    entries: proposal.report.entries, invalidatesIndex: proposal.report.invalidatesIndex,
  })}) as ApprovedSyncCandidate;
  approvals.set(owner, {proposal, decision});
  return owner;
}

function makeEnvelope(proposal: Proposal, decision: SyncApprovalDecision, transaction: string, fs: TransactionFiles): IncrementalEnvelope {
  const {old, observe} = proposal.session;
  const policy = proposal.session.capacity?.policy;
  const {entries, fingerprint} = proposal.report;
  const required = new Set<string>();
  for (const entry of entries) for (let dir = parentOf(entry.path); dir; dir = parentOf(dir)) required.add(dir);
  const plan: RecoveryPlan = {
    schema_version: policy ? 2 : 1, ...(policy ? {policy_identity: policy.identity} : {}),
    mode: 'sync', transaction_id: transaction, root_identity: localIdentity(fs.fact('')!),
    project_context: observe.projectContext, config_hash: observe.configHash, scope_fingerprint: observe.scopeFingerprint,
    inventory_hash: entries.find(entry => entry.path === INVENTORY)!.after!.sha256,
    approval_fingerprint: fingerprint, approval_reason: decision.reason,
    directories: [...required].sort(compareText).map(path => ({path, before_identity: localIdentity(fs.fact(path)!)})),
    entries, acceptance_last: SNAPSHOT,
  };
  return {schema_version: plan.schema_version, kind: 'incremental_sync', plan,
    scaffold: BOOTSTRAP_DIRECTORIES.map(path => localIdentity(fs.fact(path)!)),
    originals: entries.map(entry => old.originals.get(entry.path)?.identity ?? null),
    historical: old.historical, index: old.originals.get(INDEX) ?? null, prior_context: old.model.snapshot.project_context,
    desired_status: decision.status, review: proposal.review};
}

export async function applySync(candidate: ApprovedSyncCandidate): Promise<SyncApplyResult> {
  guardPrototypes();
  const authority = approvals.get(candidate);
  if (!authority || authority.proposal.session.busy || authority.proposal.session.stopped ||
      authority.proposal.session.capacity !== activeCandidateBudget()) return invalid();
  const {proposal, decision} = authority;
  const session = proposal.session;
  session.busy = true;
  approvals.delete(candidate);
  const {fs, old, observe, lock, source} = session;
  const exactPublishedReadback = session.capacity && usesExpandedReportEnvelope(session.capacity.policy);
  let staged = false;
  try {
    const lease = await checkLock(fs, readIncrementalLease(lock));
    const {envelope, bytes} = checkedEnvelope(makeEnvelope(proposal, decision, lease.transaction_id, fs), fs.budget.account);
    const measureModel = session.capacity && measureWork(session.capacity);
    if (session.capacity) await candidatePhase('sync.apply.admission_model', () => verifyManagedArtifacts(proposal.bytes));
    const model = measureModel?.();
    const entries = effectiveEntries(envelope);
    const plan_hash = fs.budget.hash(bytes);
    for (const entry of entries) if (!fs.has(entry.path) && await fs.discover(entry.path, 'pair')) return uncertain();
    await verifyOriginals(fs, old.originals);
    if (old.stateBytes && !(await fs.read(STATE)).equals(old.stateBytes)) return uncertain();
    const measureSource = session.capacity && measureWork(session.capacity);
    const fresh = () => candidatePhase('sync.apply.source_recheck', () => recheckIncrementalSource(fs, source));
    await fresh();
    if (session.capacity) {
      checkV2RecoveryLayout(fs, envelope.plan);
      if (isExpandedCandidatePolicy(session.capacity.policy)) {
        checkTerminalReader(old.raw, session.capacity, session.oldModelWork ?? uncertain());
        checkTerminalReader(proposal.bytes, session.capacity, model ?? uncertain());
      }
      await candidatePhase('sync.apply.admission', () => admitV2Transaction(fs.root, session.capacity!, envelope.plan, bytes.length,
        (envelope.index?.image.size_bytes ?? 0) + (envelope.historical?.image.size_bytes ?? 0),
        {source:measureSource?.(), model, oldModel:session.oldModelWork, review:proposal.reviewWork,
          ...(exactPublishedReadback ? {validatesExactPublishedBytes:true as const} : {})}));
    }
    staged = true;
    session.capacity?.markMutation('recovery_required');
    await candidatePhase('sync.apply.staging', async () => {
      if (!fs.fact(STAGING)) await fs.mkdir(STAGING);
      await fs.create(PLAN, bytes);
      for (const dir of [OLD, NEW, WITNESS]) await fs.mkdir(dir);
      // The probe facts were initially observed under absent directories.
      for (const probe of [PROBE, PROBE_LINK]) await fs.discover(probe, 'pair');
      await proveLinkCapability(fs);
      await discoverSlots(fs, envelope);
      for (const [index, entry] of entries.entries()) {
        if (unchanged(entry)) continue;
        if (entry.before) {
          const body = entry.path === INDEX ? await fs.read(INDEX) : old.raw.get(entry.path)!;
          if (fs.budget.hash(body) !== entry.before.sha256) return uncertain();
          await fs.create(oldSlot(index), body, 'pair');
        }
        if (entry.after) await fs.create(slot(index), proposal.bytes.get(entry.path)!, 'pair');
      }
      await incrementalImages(fs, envelope, 'prepared');
      await fs.verify();
    });
    let marker = incrementalState(envelope.plan, plan_hash, 'prepared');
    let stateBytes = await publishState(fs, marker, old.stateBytes);
    marker = incrementalState(envelope.plan, plan_hash, 'applying');
    stateBytes = await publishState(fs, marker, stateBytes);
    await fresh();
    await fs.verify();
    if (!(await fs.read(PLAN)).equals(bytes)) return uncertain();
    await verifyMarker(fs, marker);
    await candidatePhase('sync.apply.publication', async () => {
      for (const [index, entry] of entries.entries()) {
        if (entry.path === SNAPSHOT) {
          const interim = await incrementalImages(fs, envelope, 'applying');
          if (entries.slice(0, -1).some((item, position) => !afterProved(item, interim.states[position]))) return uncertain();
          await fresh();
          await fs.verify();
          if (!(await fs.read(PLAN)).equals(bytes)) return uncertain();
          await verifyMarker(fs, marker);
        }
        await publishEntry(fs, entry, index);
      }
    });
    const published = await incrementalImages(fs, envelope, 'applying', true);
    if (entries.some((entry, index) => !afterProved(entry, published.states[index]))) return uncertain();
    published.after.delete(INDEX);
    if (exactPublishedReadback) {
      if (published.after.size !== proposal.bytes.size) return uncertain();
    } else await candidatePhase('sync.apply.published_validation', () => verifyManagedArtifacts(published.after));
    for (const entry of entries) {
      if (entry.after && !published.after.get(entry.path)?.equals(proposal.bytes.get(entry.path)!)) return uncertain();
    }
    await fresh();
    await fs.verify();
    marker = incrementalState(envelope.plan, plan_hash, 'completed', 'committed', decision.status === 'synced');
    await publishState(fs, marker, stateBytes);
    await incrementalImages(fs, envelope, 'committed');
    await candidatePhase('sync.apply.cleanup', () => clearIncrementalStage(fs, envelope, 'committed'));
    await incrementalImages(fs, envelope, 'committed');
    await verifyMarker(fs, marker);
    await fresh();
    await fs.verify();
    await finishSession(session, true);
    session.capacity?.markMutation('committed');
    return {transaction_id: marker.transaction_id, plan_hash, approval_fingerprint: decision.fingerprint,
      project_context: observe.projectContext, phase: 'completed', outcome: 'committed', status: decision.status,
      baselineAccepted: true, synced: decision.status === 'synced'};
  } catch (error) {
    if (!session.stopped) await finishSession(session, !staged);
    return failure(error);
  }
}
