import { activeCandidateBudget, operationBudget } from '../resources/transaction-admission';
﻿import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import type { BootstrapPreparation, BootstrapPreparationReport } from './index';
import type { ProjectStructuralResult } from '../analyzers';
import { buildAnalyzedGraph } from '../analyzers';
import type { GraphDocument } from '../contracts/relations';
import type { ReviewLevel, SourceSnapshot } from '../contracts/snapshot';
import type { SourceCoverage } from '../contracts/coverage';
import type { Evidence } from '../contracts/models';
import type { RootIdentity } from '../source/absence';
import type { ProjectRoot } from '../infrastructure/paths';
import { normalizeRelative } from '../infrastructure/paths';
import { InfrastructureError } from '../infrastructure/errors';
import { hashBytes } from '../infrastructure/hashing';
import { serializePublishedYaml } from '../infrastructure/yaml';
import { managedArtifact } from '../sync/paths';
import { createKnowledgeIndex, indexedRecordEvidence, type LocatedRecord } from '../knowledge';
import { validateRequirementChange, type ChangeDecision, type Requirement } from '../knowledge/lifecycle';
import { validateGraphForPersistence, validateKnowledgeForPersistence } from '../validation/validator';
import { graphResourceDiagnostic, validateGraphReferences } from '../graph/validation';
import { isExpandedCandidatePolicy, ResourceLimitError } from '../resources/policy';
import { prepareOwnedObservations, ownedKnowledge } from '../graph/nodes';
import { ownedEvidencePlan, type OwnedClaimPlan } from '../evidence/verification';
import { QueryBudget } from '../context/budget';
import { workRefused } from '../context/selection-work';
import { validateDatabaseIntegrity } from '../database/integrity';
import { validateSourceSnapshotForPersistence } from '../source/snapshot';
import { calculateSourceCoverage, validateSourceCoverageForPersistence } from '../source/coverage';
import { guardUpgradeMarker, UpgradeMarkerError } from '../sync/observation';
import { capture, changed, compare, exact, invalid, limit, reason } from './intake';
import { observeManaged, SNAPSHOT, SEMANTIC, type ManagedObservation } from './managed';

export interface BootstrapReviewClaim {
 readonly path: string; readonly hash: string; readonly review_levels: readonly ReviewLevel[]; readonly reason: string;
}
export interface BootstrapRequirementApproval { readonly draft: Requirement; readonly decisions: readonly ChangeDecision[] }
export interface BootstrapCandidateInput {
 readonly records: readonly LocatedRecord[];
 readonly semanticGraph: GraphDocument;
 readonly reviews: readonly BootstrapReviewClaim[];
 readonly requirementApprovals: readonly BootstrapRequirementApproval[];
}
export interface BootstrapApprovalDecision { readonly fingerprint: string; readonly reason: string }
export interface BootstrapArtifact { readonly path: string; readonly sha256: string; readonly sizeBytes: number; readonly content: string }
type Evaluation = ReturnType<ReturnType<OwnedClaimPlan['prepare']>>;
export type BootstrapEvidenceReceipt =
 | {readonly recordId: string; readonly evaluation: Evaluation}
 | {readonly origin: 'structural_analysis' | 'semantic_review'; readonly from: string; readonly relation: string; readonly to: string; readonly evaluation: Evaluation};
type Metadata = Omit<BootstrapArtifact, 'content'>;
export interface BootstrapCandidateReport {
 readonly schema_version: 1;
 readonly status: 'validated';
 readonly baselineState: 'absent';
 readonly baselineAccepted: false;
 readonly synced: false;
 readonly approvalRequired: true;
 readonly fingerprint: string;
 readonly resourcePolicy?: {readonly identity: string; readonly journalVersion: 2};
 readonly projectContext: BootstrapPreparationReport['projectContext'];
 readonly configHash: string;
 readonly scopeFingerprint: string;
 readonly inventoryHash: string;
 readonly observationSummary: BootstrapPreparationReport['observationSummary'];
 readonly currentCoverage: SourceCoverage;
 readonly projectedCoverage: SourceCoverage;
 readonly reviews: readonly BootstrapReviewClaim[];
 readonly requirementApprovals: readonly {id: string; decisions: readonly ChangeDecision[]}[];
 readonly counts: {records: number; structuralEdges: number; semanticEdges: number; evidenceReferences: number; evidenceWork: number};
 readonly evidence: readonly BootstrapEvidenceReceipt[];
 readonly database: {valid: true; counts: {entities:number; tables:number; mappings:number; migrations:number; procedures:number}};
 readonly pending: {adequacy: 'unknown'; incompleteDiscovery: boolean; unreviewedHashed: number; unavailable: number; analysisGaps: number; evidenceWarnings: number};
 readonly managed: ManagedObservation;
 readonly artifacts: readonly Metadata[];
}
export interface BootstrapCandidate { report(): BootstrapCandidateReport; artifacts(): BootstrapArtifact[] }
export interface BootstrapStagingPlan {
 readonly schema_version: 1; readonly status: 'authorized_candidate'; readonly baselineAccepted: false; readonly synced: false;
 readonly decision: BootstrapApprovalDecision; readonly fingerprint: string;
 readonly resourcePolicy?: BootstrapCandidateReport['resourcePolicy'];
 readonly projectContext: BootstrapCandidateReport['projectContext']; readonly configHash: string;
 readonly scopeFingerprint: string; readonly inventoryHash: string;
 readonly managed: ManagedObservation; readonly requiredDirectories: readonly string[];
 readonly artifacts: readonly BootstrapArtifact[];
 readonly acceptanceLast: typeof SNAPSHOT;
 readonly requiredRechecks: readonly ['root', 'configuration', 'inventory', 'target_absences', 'parent_identities', 'sync_state', 'approval'];
}
export interface ApprovedBootstrapCandidate { plan(): BootstrapStagingPlan }
interface PreparationState {
 root: ProjectRoot; identity: RootIdentity; analysis: ProjectStructuralResult; report: BootstrapPreparationReport;
}
interface CandidateState {
 preparation: BootstrapPreparation;
 report: BootstrapCandidateReport;
 artifacts: BootstrapArtifact[];
 stamps: Awaited<ReturnType<typeof observeManaged>>['stamps'];
 exactStamps: Awaited<ReturnType<typeof observeManaged>>['exactStamps'];
 harnessNames: string[] | null;
}
interface CandidateOwners {
 candidates: WeakMap<BootstrapCandidate, CandidateState>;
 approved: WeakMap<ApprovedBootstrapCandidate, {candidate: CandidateState; plan: BootstrapStagingPlan}>;
}

/** Each engine has a separate owner domain. Only the barrel holds the production engine. */
export function createCandidateEngine() {
 const owners: CandidateOwners = {candidates: new WeakMap(), approved: new WeakMap()};
 return {
  build: (preparation: BootstrapPreparation, state: PreparationState, input: unknown, recheck: () => Promise<void>) =>
   buildCandidate(owners.candidates, preparation, state, input, recheck),
  authorize: (candidate: BootstrapCandidate, input: unknown) => authorize(owners, candidate, input),
  handoff: (approved: ApprovedBootstrapCandidate) => {
   const state = owners.approved.get(approved) ?? invalid();
   return {preparation: state.candidate.preparation, plan: structuredClone(state.plan),
    stamps: structuredClone(state.candidate.stamps), exactStamps: structuredClone(state.candidate.exactStamps),
    harnessNames: state.candidate.harnessNames?.slice() ?? null, counts: structuredClone(state.candidate.report.counts)};
  }
 };
}

function list(value: unknown, maximum: number): unknown[] {
 if (!Array.isArray(value)) return invalid();
 if (value.length > maximum) return limit();
 return value;
}
function intake(input: unknown, observed: BootstrapPreparationReport) {
 const budget = activeCandidateBudget();
 const maximumReviews = budget && isExpandedCandidatePolicy(budget.policy) ? 15_000 : 10_000;
 const dto = exact(capture(input, undefined, undefined, maximumReviews), ['records', 'semanticGraph', 'reviews', 'requirementApprovals']);
 const records = createKnowledgeIndex(list(dto.records, 1000) as LocatedRecord[]).all();
 if (records.filter(entry => entry.record.type === 'project').length !== 1) return invalid();
 const files = new Map(observed.inventory.files.map(file => [file.path, file]));
 const seen = new Set<string>();
 const reviews = list(dto.reviews, maximumReviews).map(value => {
  const review = exact(value, ['path', 'hash', 'review_levels', 'reason']);
  if (typeof review.path !== 'string' || typeof review.hash !== 'string' || seen.has(review.path)) return invalid();
  const file = files.get(review.path);
  if (!file || file.read_status !== 'hashed' || file.hash !== review.hash) return invalid();
  const levels = list(review.review_levels, 4);
  if (!levels.length || new Set(levels).size !== levels.length ||
      levels.some(level => level !== 'structural' && level !== 'dependency' && level !== 'semantic' && level !== 'traceability')) return invalid();
  seen.add(review.path);
  return {path: review.path, hash: review.hash, review_levels: (levels as ReviewLevel[]).sort(compare), reason: reason(review.reason)};
 }).sort((a, b) => compare(a.path, b.path));
 const approvals = new Map<string, {draft: Requirement; decisions: ChangeDecision[]}>();
 for (const value of list(dto.requirementApprovals, 1000)) {
  const approval = exact(value, ['draft', 'decisions']);
  const draft = validateKnowledgeForPersistence(approval.draft);
  if (draft.type !== 'requirement' || draft.status !== 'draft' || approvals.has(draft.id)) return invalid();
  const decisions = list(approval.decisions, 10);
  if (decisions.length !== 1) return invalid();
  const decision = exact(decisions[0], ['kind', 'previous', 'proposed', 'reason']);
  if (decision.kind !== 'approval' || typeof decision.previous !== 'string' || typeof decision.proposed !== 'string') return invalid();
  approvals.set(draft.id, {draft, decisions: [{kind: 'approval', previous: decision.previous, proposed: decision.proposed, reason: reason(decision.reason)}]});
 }
 const semantic = validateGraphForPersistence(exact(dto.semanticGraph, ['schema_version', 'edges']), 'semantic_review');
 return {records, reviews, approvals, semantic};
}

/** Hash canonical compact JSON without allocating a joined report string. */
function fingerprint(report: Omit<BootstrapCandidateReport, 'fingerprint'>): string {
 const hash = createHash('sha256');
 const capacity = activeCandidateBudget();
 let bytes = 0;
 function emit(token: string) {
  const length = Buffer.byteLength(token);
  bytes += length;
  // Reserve the fixed fingerprint property in the published report.
  if (capacity) {
   capacity.check('review.report_bytes', bytes + 88, 'lower_bound', 'BOOTSTRAP_LIMIT', 'Complete Bootstrap review report bytes.');
   capacity.charge('work.codec_bytes', length, 'BOOTSTRAP_LIMIT', 'Bootstrap review fingerprint work.');
  } else if (bytes > 16 * 1024 * 1024 - 88) limit();
  hash.update(token);
 }
 function encode(value: unknown) {
  if (value === null || typeof value !== 'object') { emit(JSON.stringify(value)); return; }
  const array = Array.isArray(value);
  emit(array ? '[' : '{');
  const keys = array ? Object.keys(value) : Object.keys(value).sort(compare);
  for (let i = 0; i < keys.length; i++) {
   if (i) emit(',');
   const key = keys[i];
   if (!array) { emit(JSON.stringify(key)); emit(':'); }
   encode((value as Record<string, unknown>)[key]);
  }
  emit(array ? ']' : '}');
 }
 if (report.resourcePolicy) encode(['ip20-bootstrap-candidate-v2', report]);
 else encode(report);
 return 'sha256:' + hash.digest('hex');
}

async function buildCandidate(candidates: CandidateOwners['candidates'], preparation: BootstrapPreparation, state: PreparationState, input: unknown,
 recheck: () => Promise<void>): Promise<BootstrapCandidate> {
 const a = state.report;
 const {records, reviews, approvals, semantic} = intake(input, a);
 let evidenceReferences = 0;
 function references(count: number) {
  evidenceReferences += count;
  if (evidenceReferences > 10000) limit();
 }
 function countEvidence(items: Evidence[]) {
  for (const item of items) references(1 + (item.inputs?.length ?? 0));
 }
 for (const {record} of records) countEvidence(record.evidence);
 for (const document of [semantic, a.structuralGraph]) {
  for (const item of document.edges) countEvidence(item.evidence);
 }
 const requirementApprovals: BootstrapCandidateReport['requirementApprovals'][number][] = [];
 for (const {record} of records) {
  if (record.type !== 'requirement') continue;
  const approval = approvals.get(record.id);
  if (record.status === 'draft' && !approval) continue;
  if (record.status !== 'approved' || !approval) return invalid();
  const claim = (r: Requirement) => [r.title, r.description, r.acceptance_criteria];
  if (!isDeepStrictEqual(claim(approval.draft), claim(record))) return invalid();
  countEvidence(approval.draft.evidence);
  countEvidence(record.evidence);
  if (!validateRequirementChange(approval.draft, record, approval.decisions, a.inventory).ok) return invalid();
  requirementApprovals.push({id: record.id, decisions: approval.decisions});
  approvals.delete(record.id);
 }
 if (approvals.size) return invalid();

 const merged = buildAnalyzedGraph(state.analysis, records, semantic);
 const validation = validateGraphReferences(semantic, 'semantic_review', merged.nodes);
 if (!validation.ok) {
  const code = validation.diagnostics[0]?.code ?? 'INVALID_CONTRACT';
  const resource = activeCandidateBudget() ? graphResourceDiagnostic(validation) : undefined;
  if (resource) throw new ResourceLimitError(code, 'Bootstrap semantic graph capacity exceeded.', resource);
  throw new InfrastructureError(code, 'Invalid bootstrap semantic graph.');
 }
 const semanticDocument = validation.graph.document();
 semanticDocument.edges.sort((a, b) => compare(a.from, b.from) || compare(a.relation, b.relation) || compare(a.to, b.to));
 const database = validateDatabaseIntegrity(merged.graph);
 if (!database.ok) throw new InfrastructureError(database.diagnostics[0]?.code ?? 'INVALID_CONTRACT', 'Bootstrap database integrity failed.');
 const documents = new Map<string, unknown>(records.map(entry => [entry.path, entry.record]));
 documents.set(SEMANTIC, semanticDocument);
 documents.set('.harness/source-inventory.yaml', a.inventory);
 documents.set('.harness/source-graph.yaml', a.structuralGraph);
 const targets = [...documents.keys(), SNAPSHOT, '.harness/coverage.yaml'].sort(compare);
 const budget = new QueryBudget(activeCandidateBudget());
 const evidence: BootstrapEvidenceReceipt[] = [];
 try {
  const knowledge = ownedKnowledge(merged.nodes) ?? invalid();
  let observations: ReturnType<typeof prepareOwnedObservations> | undefined;
  const lookup = () => observations ??= prepareOwnedObservations(merged.nodes, budget);
  const evaluate = (plan: OwnedClaimPlan) => plan.prepare(budget, lookup)();
  for (const {record} of records) {
   evidence.push({recordId: record.id, evaluation: evaluate(indexedRecordEvidence(knowledge, record.id, budget))});
  }
  for (const document of [a.structuralGraph, semanticDocument]) {
   for (const {from, relation, to, origin, evidence: items} of document.edges) {
    // The merged edge can carry both origins. Evaluate this validated document's
    // contribution independently with the accepted IP-05 evaluator.
    const count = items.reduce((total, item) => total + 1 + (item.inputs?.length ?? 0), 0);
    const plan = ownedEvidencePlan(items.length, count, i => items[i], () => [origin]);
    evidence.push({from, relation, to, origin, evaluation: evaluate(plan)});
   }
  }
 } catch (error) {
  if (error === workRefused) return limit();
  throw error;
 }

 try { await guardUpgradeMarker(state.root)(); }
 catch (error) {
  if (error instanceof UpgradeMarkerError && error.presence === 'uncertain') {
   throw new InfrastructureError('BOOTSTRAP_INELIGIBLE', 'Managed state is unavailable or unsafe.');
  }
  throw error;
 }
 const first = await observeManaged(state.root, state.identity, targets);
 const snapshot = validateSourceSnapshotForPersistence({
  schema_version: 1, scope: a.inventory.scope, scope_fingerprint: a.scopeFingerprint, project_context: a.projectContext,
  files: reviews.map(({path, hash, review_levels}) => ({path, hash, review_levels}))
 } satisfies SourceSnapshot);
 const coverage = (baseline: SourceSnapshot | null) =>
  validateSourceCoverageForPersistence(calculateSourceCoverage(a.inventory, a.projectContext, baseline));
 const currentCoverage = coverage(null);
 const projectedCoverage = coverage(snapshot);
 documents.set(SNAPSHOT, snapshot);
 documents.set('.harness/coverage.yaml', projectedCoverage);
 const artifacts: BootstrapArtifact[] = [];
 let artifactBytes = 0;
 const folded = new Set<string>();
 const publicationBudget = operationBudget('artifact.publish');
 const active = activeCandidateBudget();
 for (const path of targets) {
  if (normalizeRelative(path) !== path || folded.has(path.toLowerCase())) return invalid();
  folded.add(path.toLowerCase());
  const content = serializePublishedYaml(documents.get(path), managedArtifact(path), publicationBudget);
  const sizeBytes = Buffer.byteLength(content);
  artifactBytes += sizeBytes;
  if (active) publicationBudget.check('transaction.image_set_bytes', artifactBytes, 'lower_bound', 'BOOTSTRAP_LIMIT', 'Bootstrap image bytes.');
  else if (artifactBytes > 24 * 1024 * 1024) return limit();
  artifacts.push({path, content, sizeBytes, sha256: hashBytes(Buffer.from(content))});
 }
 const inventoryHash = artifacts.find(item => item.path === '.harness/source-inventory.yaml')!.sha256;
 const facts: Omit<BootstrapCandidateReport, 'fingerprint'> = {
  schema_version: 1, status: 'validated', baselineState: 'absent', baselineAccepted: false, synced: false, approvalRequired: true,
  projectContext: a.projectContext, configHash: a.configHash, scopeFingerprint: a.scopeFingerprint, inventoryHash,
  observationSummary: a.observationSummary, currentCoverage, projectedCoverage, reviews, requirementApprovals,
  counts: {records: records.length, structuralEdges: a.structuralGraph.edges.length, semanticEdges: semanticDocument.edges.length,
   evidenceReferences, evidenceWork: budget.work},
  evidence, database: {valid: true, counts: database.model.counts},
  pending: {adequacy: 'unknown', incompleteDiscovery: !a.inventory.complete,
   unreviewedHashed: a.observationSummary.hashedCount - reviews.length,
   unavailable: a.inventory.files.length - a.observationSummary.hashedCount,
   analysisGaps: a.analysis.candidates.filter(x => !x.levels.length || x.dependency_reason !== undefined).length,
   evidenceWarnings: evidence.filter(x => x.evaluation.status !== 'verified' || x.evaluation.warnings.length > 0).length},
  managed: first.observation, artifacts: artifacts.map(({content: _content, ...metadata}) => metadata)
 };
 const complete = active ? {...facts, resourcePolicy: {identity: active.policy.identity, journalVersion: 2 as const}} : facts;
 const report = {...complete, fingerprint: fingerprint(complete)};
 await recheck();
 const last = await observeManaged(state.root, state.identity, targets);
 if (!isDeepStrictEqual(first, last)) return changed();
 const candidate: BootstrapCandidate = Object.freeze({
  report: () => structuredClone(candidates.get(candidate)!.report),
  artifacts: () => structuredClone(candidates.get(candidate)!.artifacts)
 });
 candidates.set(candidate, {preparation, report, artifacts, stamps: last.stamps, exactStamps: last.exactStamps,
  harnessNames: last.harnessNames});
 return candidate;
}

function authorize({candidates, approved}: CandidateOwners, candidate: BootstrapCandidate, input: unknown): ApprovedBootstrapCandidate {
 const state = candidates.get(candidate) ?? invalid();
 const decision = exact(capture(input, 16384, 16), ['fingerprint', 'reason']);
 if (decision.fingerprint !== state.report.fingerprint) {
  throw new InfrastructureError('APPROVAL_REQUIRED', 'Approval fingerprint does not match the bootstrap candidate.');
 }
 const {fingerprint, projectContext, configHash, scopeFingerprint, inventoryHash, managed, resourcePolicy} = state.report;
 const required = new Set<string>();
 for (const {path} of state.artifacts) {
  for (let i = path.lastIndexOf('/'); i >= 0; i = path.lastIndexOf('/', i - 1)) required.add(path.slice(0, i));
 }
 const plan: BootstrapStagingPlan = {
  schema_version: 1, status: 'authorized_candidate', baselineAccepted: false, synced: false,
  decision: {fingerprint, reason: reason(decision.reason)}, fingerprint, projectContext, configHash, scopeFingerprint,
  inventoryHash, managed, requiredDirectories: [...required].sort(compare), artifacts: state.artifacts,
  ...(resourcePolicy ? {resourcePolicy} : {}),
  acceptanceLast: SNAPSHOT, requiredRechecks: ['root', 'configuration', 'inventory', 'target_absences', 'parent_identities', 'sync_state', 'approval']
 };
 const owner: ApprovedBootstrapCandidate = Object.freeze({plan: () => structuredClone(approved.get(owner)!.plan)});
 approved.set(owner, {candidate: state, plan});
 return owner;
}
