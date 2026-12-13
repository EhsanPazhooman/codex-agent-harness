import { activeCandidateBudget, hasCandidateWriter, operationBudget } from '../resources/transaction-admission';
import { isDeepStrictEqual } from 'node:util';
import { capture as captureProposal, exact, reason as approvalReason } from '../bootstrap/intake';
import { parseIdentity } from '../contracts/identities';
import type { GraphDocument } from '../contracts/relations';
import type { SourceInventory } from '../contracts/source';
import type { ProjectContext, ReviewLevel, SourceSnapshot } from '../contracts/snapshot';
import { usesExpandedReportEnvelope } from '../resources/policy';
import { compactJsonBytes, expandedReportSize } from '../context/compact-json';
import { QueryBudget } from '../context/budget';
import { ownedEvidencePlan } from '../evidence/verification';
import { ownedKnowledge, prepareOwnedObservations, type NodeIndex } from '../graph/nodes';
import { hashBytes } from '../infrastructure/hashing';
import { canonicalJson, serializeYaml, serializePublishedYaml } from '../infrastructure/yaml';
import { createKnowledgeIndex, indexedRecordEvidence, type LocatedRecord } from '../knowledge/index';
import { validateRequirementChange, type ChangeDecision, type DecisionKind, type Requirement } from '../knowledge/lifecycle';
import type { SourceComparison } from '../source/comparison';
import { calculateSourceCoverage } from '../source/coverage';
import { validateSourceSnapshotForPersistence } from '../source/snapshot';
import { validateKnowledgeRecordType } from '../validation/validator';
import { verifyManagedArtifacts } from './bootstrap-transaction';
import { guardPrototypes, invalid, limit } from './intake';
import { uncertain } from './observation';
import { INVENTORY, SNAPSHOT, managedArtifact, recordLeaf } from './paths';

export type ManagedImage = ReturnType<typeof verifyManagedArtifacts>;
export const STRUCTURAL = '.harness/source-graph.yaml';
export const SEMANTIC = 'project-knowledge/graph/relationships.yaml';
export const COVERAGE = '.harness/coverage.yaml';
export const GLOBAL = 'project-knowledge/global.yaml';
export const IMAGE_LIMIT = 24 * 1024 * 1024;
const REPORT_LIMIT = 16 * 1024 * 1024;
const levels: readonly ReviewLevel[] = ['dependency', 'semantic', 'structural', 'traceability'];
export const compareText = (a: string, b: string): number => a < b ? -1 : a > b ? 1 : 0;
export const digest = (value: unknown): value is string => typeof value === 'string' &&
  value.length === 71 && /^sha256:[0-9a-f]{64}$/.test(value);

export interface SyncReview {
  path: string;
  hash: string;
  review_levels: ReviewLevel[];
  reason: string;
}
export interface SyncRemoval { id: string; path: string; beforeHash: string; reason: string }
export interface SyncRequirementChange { id: string; draft?: Requirement; decisions: ChangeDecision[] }
export interface SyncReviewMetadata {
  reviews: SyncReview[];
  recordRemovals: SyncRemoval[];
  requirementChanges: SyncRequirementChange[];
  rereviewReason?: string;
}
export interface SyncCandidateInput extends SyncReviewMetadata {
  records: LocatedRecord[];
  semanticGraph: GraphDocument;
}
export interface SyncApprovalDecision { fingerprint: string; reason: string; status: 'pending' | 'synced' }
export const yamlBytes = (data: unknown): Buffer => Buffer.from(serializeYaml(data));

export function checkReportSize(value: unknown, candidate = activeCandidateBudget()): number {
  let work = 256 * 1024 * 1024;
  const size = candidate && usesExpandedReportEnvelope(candidate.policy)
    ? expandedReportSize(value, candidate, 'SYNC_LIMIT') : compactJsonBytes(value, cost => {
    if ((work -= cost) < 0) return false;
    candidate?.charge('work.codec_bytes', cost, 'SYNC_LIMIT', 'Incremental report and fingerprint processing work.');
    return true;
  });
  if (size === null) return limit('Incremental report processing work.');
  if (candidate) candidate.check('review.report_bytes', size, 'exact', 'SYNC_LIMIT', 'Incremental report bytes.');
  else if (size > REPORT_LIMIT) return limit('Incremental report bytes.');
  return size;
}

export function reportBytes(value: unknown): Buffer {
  const size = checkReportSize(value);
  const candidate = activeCandidateBudget();
  const expanded = candidate && usesExpandedReportEnvelope(candidate.policy) ? candidate : undefined;
  const release = expanded?.reserve('retained.codec_input_bytes', size, 'SYNC_LIMIT', 'Canonical report buffer.');
  try {
    const releaseText = expanded?.reserve('retained.codec_emission_bytes', 2 * size, 'SYNC_LIMIT', 'Canonical report string.');
    try {
      expanded?.charge('work.codec_bytes', size, 'SYNC_LIMIT', 'Canonical report encoding bytes.');
      return Buffer.from(JSON.stringify(value, (_key, child: unknown) =>
        child && typeof child === 'object' && !Array.isArray(child)
          ? Object.fromEntries(Object.keys(child).sort().map(key => [key, (child as Record<string, unknown>)[key]]))
          : child));
    } finally { releaseText?.(); }
  } finally { release?.(); }
}

export function captureCandidate(input: unknown): SyncCandidateInput {
  guardPrototypes();
  const value = captureProposal(input);
  exact(value, ['records', 'semanticGraph', 'reviews', 'recordRemovals', 'requirementChanges',
    ...(value && Object.hasOwn(value, 'rereviewReason') ? ['rereviewReason'] : [])]);
  const candidate = value as SyncCandidateInput;
  if (!Array.isArray(candidate.records) || !Array.isArray(candidate.reviews) ||
      !Array.isArray(candidate.recordRemovals) || !Array.isArray(candidate.requirementChanges)) return invalid();
  if (candidate.recordRemovals.length > 1000 || candidate.requirementChanges.length > 1000) return limit('Review decisions.');
  const field = (value: unknown, key: string): unknown => value !== null && typeof value === 'object' &&
    Object.hasOwn(value, key) ? (value as Record<string, unknown>)[key] : undefined;
  let total = 0;
  const admit = (value: unknown) => {
    if (!Array.isArray(value)) return;
    for (const item of value) {
      const inputs = field(item, 'inputs');
      total += 1 + (Array.isArray(inputs) ? inputs.length : 0);
      if (total > 10000) return limit('Evidence references.');
    }
  };
  for (const item of candidate.records) admit(field(field(item, 'record'), 'evidence'));
  for (const item of candidate.requirementChanges) admit(field(field(item, 'draft'), 'evidence'));
  const edges = field(candidate.semanticGraph, 'edges');
  if (Array.isArray(edges)) for (const edge of edges) admit(field(edge, 'evidence'));
  return candidate;
}

export function captureDecision(input: unknown): SyncApprovalDecision {
  guardPrototypes();
  const fields = exact(captureProposal(input, 16384, 16), ['fingerprint', 'reason', 'status']);
  if (!digest(fields.fingerprint) || (fields.status !== 'pending' && fields.status !== 'synced')) return invalid();
  return {fingerprint: fields.fingerprint, reason: approvalReason(fields.reason), status: fields.status};
}

export function compatible(snapshot: SourceSnapshot, inventory: SourceInventory, context: ProjectContext): boolean {
  return snapshot.scope_fingerprint === inventory.scope_fingerprint && snapshot.project_context.project_id === context.project_id &&
    snapshot.project_context.branch !== null && snapshot.project_context.branch === context.branch;
}

function transitionDecisions(before: Requirement, after: Requirement): DecisionKind[] {
  const claim = (item: Requirement) => [item.title, item.description, item.acceptance_criteria];
  if (before.status !== 'draft' && !isDeepStrictEqual(claim(before), claim(after))) {
    return before.status === 'implemented' || before.status === 'verified' ? ['approval', 'correction'] : ['approval'];
  }
  if (before.status === after.status) return [];
  if (before.status === 'draft') return ['approval'];
  if (after.status === 'deprecated') return ['deprecation'];
  if (after.status === 'verified') return ['verification'];
  if (before.status === 'approved' && after.status === 'implemented') return ['implementation'];
  return ['correction'];
}

function evidenceCount(items: Requirement['evidence']): number {
  return items.reduce((total, item) => total + 1 + (item.inputs?.length ?? 0), 0);
}

export function evaluateProposal(old: ManagedImage, oldHashes: ReadonlyMap<string, string>, records: LocatedRecord[],
    semantic: GraphDocument, structural: GraphDocument, nodes: NodeIndex, inventory: SourceInventory,
    context: ProjectContext, metadata: SyncReviewMetadata, comparison: SourceComparison) {
  const {reviews, recordRemovals, requirementChanges, rereviewReason} = metadata;
  const priorById = new Map(old.records.map(entry => [entry.record.id, entry]));
  const priorByPath = new Map(old.records.map(entry => [entry.path.toLowerCase(), entry]));
  const proposedById = new Map(records.map(entry => [entry.record.id, entry]));
  if (!records.some(item => item.path === GLOBAL && item.record.id === old.records.find(entry => entry.path === GLOBAL)?.record.id)) return invalid();
  const removals = new Map<string, SyncRemoval>();
  const changes = new Map<string, SyncRequirementChange>();
  for (const removal of recordRemovals) {
    exact(removal, ['id', 'path', 'beforeHash', 'reason']);
    const prior = priorById.get(removal.id);
    if (!prior || removals.has(removal.id) || removal.path === GLOBAL || prior.path !== removal.path ||
        !digest(removal.beforeHash) || oldHashes.get(removal.path) !== removal.beforeHash) return invalid();
    approvalReason(removal.reason);
    removals.set(removal.id, removal);
  }
  for (const change of requirementChanges) {
    exact(change, ['id', 'decisions', ...(change && Object.hasOwn(change, 'draft') ? ['draft'] : [])]);
    if (typeof change.id !== 'string' || changes.has(change.id) || !Array.isArray(change.decisions) || !change.decisions.length) return invalid();
    for (const decision of change.decisions) {
      exact(decision, ['kind', 'previous', 'proposed', 'reason']);
      approvalReason(decision.reason);
    }
    changes.set(change.id, change);
  }
  for (const prior of old.records) {
    const proposed = proposedById.get(prior.record.id);
    if (!proposed && prior.record.type === 'requirement') return invalid();
    if (proposed?.path !== prior.path && !removals.delete(prior.record.id)) return invalid();
  }
  if (removals.size) return invalid();

  const capacity = activeCandidateBudget();
  const budget = new QueryBudget(capacity);
  let refs = 0;
  const count = (items: Requirement['evidence']) => {
    if ((refs += evidenceCount(items)) > 10000) return limit('Evidence references.');
  };
  for (const {record} of records) count(record.evidence);
  for (const graph of [semantic, structural]) for (const edge of graph.edges) count(edge.evidence);
  let inventoryBytes = capacity ? undefined : Buffer.byteLength(serializeYaml(inventory));
  for (const {path, record} of records) {
    const occupied = priorByPath.get(path.toLowerCase());
    if (occupied && (occupied.record.id !== record.id || occupied.path !== path)) return invalid();
    if (record.type !== 'requirement') continue;
    const oldRecord = priorById.get(record.id)?.record;
    if (oldRecord && oldRecord.type !== 'requirement') return invalid();
    const change = changes.get(record.id);
    if (oldRecord && change?.draft !== undefined) return invalid();
    if (!oldRecord && record.status === 'draft' && !change) continue;
    if (!oldRecord && (record.status !== 'approved' || !change?.draft)) return invalid();
    const predecessor = oldRecord ?? validateKnowledgeRecordType('requirement', change?.draft);
    if (!oldRecord && (predecessor.status !== 'draft' ||
        !isDeepStrictEqual(canonicalJson([predecessor.title, predecessor.description, predecessor.acceptance_criteria]),
          canonicalJson([record.title, record.description, record.acceptance_criteria])))) return invalid();
    if (oldRecord && isDeepStrictEqual(oldRecord, record) && !change) continue;
    const decisions = change?.decisions ?? [];
    const required = transitionDecisions(predecessor, record);
    if (decisions.length !== required.length || required.some(kind => !decisions.some(item => item.kind === kind))) return invalid();
    count(predecessor.evidence);
    count(record.evidence);
    inventoryBytes ??= Buffer.byteLength(serializeYaml(inventory, {artifact:'inventory', budget:capacity!}));
    if (!budget.charge(inventoryBytes * 8 + Buffer.byteLength(serializeYaml(predecessor)) * 12 +
        Buffer.byteLength(serializeYaml(record)) * 16)) return limit('Lifecycle verification work.');
    if (!validateRequirementChange(predecessor, record, decisions, inventory).ok) return invalid();
    changes.delete(record.id);
  }
  if (changes.size) return invalid();

  const canCarry = compatible(old.snapshot, inventory, context);
  if (!canCarry || rereviewReason !== undefined) approvalReason(rereviewReason);
  const hashed = new Map(inventory.files.filter(file => file.read_status === 'hashed').map(file => [file.path, file.hash]));
  const credit = new Map<string, SourceSnapshot['files'][number]>();
  if (canCarry) {
    for (const file of old.snapshot.files) if (hashed.get(file.path) === file.hash) credit.set(file.path, file);
  }
  const reviewed = new Set<string>();
  for (const review of reviews) {
    exact(review, ['path', 'hash', 'review_levels', 'reason']);
    approvalReason(review.reason);
    if (!digest(review.hash) || hashed.get(review.path) !== review.hash ||
        reviewed.has(review.path) || !Array.isArray(review.review_levels) ||
        review.review_levels.some(level => !levels.includes(level)) ||
        new Set(review.review_levels).size !== review.review_levels.length) return invalid();
    reviewed.add(review.path);
    if (review.review_levels.length) credit.set(review.path, {
      path: review.path, hash: review.hash, review_levels: [...review.review_levels].sort(compareText),
    });
    else credit.delete(review.path);
  }
  const snapshot = validateSourceSnapshotForPersistence({
    schema_version: 1, scope: inventory.scope, scope_fingerprint: inventory.scope_fingerprint, project_context: context,
    files: [...credit.values()].sort((a, b) => compareText(a.path, b.path)),
  });
  const projectedCoverage = calculateSourceCoverage(inventory, context, snapshot);
  const currentCoverage = calculateSourceCoverage(inventory, context, old.snapshot);
  const graphOrigins = [structural, semantic];
  const evidence = [];
  const knowledge = ownedKnowledge(nodes) ?? invalid();
  const lookup = prepareOwnedObservations(nodes, budget);
  for (const {record} of records) {
    evidence.push({recordId: record.id, evaluation: indexedRecordEvidence(knowledge, record.id, budget).prepare(budget, () => lookup)()});
  }
  for (const graph of graphOrigins) {
    for (const {from, relation, to, origin, evidence: items} of graph.edges) {
      const evaluation = ownedEvidencePlan(items.length, evidenceCount(items), i => items[i], () => [origin]).prepare(budget, () => lookup)();
      evidence.push({from, relation, to, origin, evaluation});
    }
  }
  const impact = impactCandidates(old, {records, semantic, structural}, comparison, inventory);
  const pending = {
    incompleteDiscovery: !inventory.complete, incompleteHashing: hashed.size !== inventory.files.length,
    incompatibleContext: projectedCoverage.baseline_state !== 'compatible',
    incompleteReviews: levels.some(level => projectedCoverage.metrics[level].numerator !== projectedCoverage.metrics[level].denominator),
    unresolvedSources: comparison.changes.some(change => change.kind === 'unresolved'),
    incompleteImpact: impact.incomplete,
    evidenceReview: evidence.some(item => item.origin !== 'structural_analysis' &&
      (item.evaluation.status !== 'verified' || item.evaluation.warnings.length !== 0)),
  };
  return {snapshot, currentCoverage, projectedCoverage, evidence, impact, pending, syncedEligible: !Object.values(pending).some(Boolean)};
}

export function impactCandidates(old: ManagedImage,
    current: Pick<ManagedImage, 'structural' | 'semantic' | 'records'>, comparison: SourceComparison, inventory: SourceInventory) {
  const changed = new Set(comparison.changes.filter(row => row.kind !== 'unchanged').map(row => row.path));
  const candidates: {side: 'old' | 'current'; kind: 'edge' | 'record'; from: string; to?: string; relation?: string; origin?: string}[] = [];
  let truncated = false;
  let visits = 0;
  const append = (entry: typeof candidates[number]) => {
    if (candidates.length < 1000) candidates.push(entry);
    else truncated = true;
  };
  const matches = (items: Requirement['evidence']) => items.some(item => {
    if ((visits += 1 + (item.inputs?.length ?? 0)) > 20000) return limit('Impact reference visits.');
    return changed.has(item.path) || item.inputs?.some(input => changed.has(input.path));
  });
  for (const [side, data] of [['old', old], ['current', current]] as const) {
    for (const document of [data.structural, data.semantic]) {
      for (const edge of document.edges) if (changed.has(parseIdentity(edge.from).path ?? '') ||
          changed.has(parseIdentity(edge.to).path ?? '') || matches(edge.evidence)) {
        append({side, kind: 'edge', from: edge.from, to: edge.to, relation: edge.relation, origin: edge.origin});
      }
    }
    for (const {record} of data.records) {
      if (matches(record.evidence)) append({side, kind: 'record', from: record.id});
    }
  }
  return {scope: 'direct_graph_and_evidence_references', candidates, truncated,
    incomplete: truncated || !inventory.complete || !old.inventory.complete,
    omissions: ['transitive_dependencies', 'unobserved_graph_edges']};
}

export function proposedBytes(oldBytes: ReadonlyMap<string, Buffer>, old: ManagedImage, next: {
  records: LocatedRecord[]; semantic: GraphDocument; structural: GraphDocument; inventory: SourceInventory;
  snapshot: SourceSnapshot; coverage: ManagedImage['coverage'];
}) {
  const docs = new Map<string, unknown>(next.records.map(item => [item.path, item.record]));
  docs.set(SEMANTIC, next.semantic); docs.set(STRUCTURAL, next.structural); docs.set(INVENTORY, next.inventory);
  docs.set(COVERAGE, next.coverage); docs.set(SNAPSHOT, next.snapshot);
  const prior = new Map<string, unknown>(old.records.map(item => [item.path, item.record]));
  prior.set(SEMANTIC, old.semantic); prior.set(STRUCTURAL, old.structural); prior.set(INVENTORY, old.inventory);
  prior.set(COVERAGE, old.coverage); prior.set(SNAPSHOT, old.snapshot);
  const bytes = new Map<string, Buffer>();
  const publicationBudget = operationBudget('artifact.publish');
  let total = 0;
  for (const [path, document] of docs) {
    recordLeaf(path);
    const original = oldBytes.get(path);
    const artifact = managedArtifact(path);
    const scaled = publicationBudget.policy.scaled;
    const codec = scaled ? {artifact, budget:publicationBudget} : undefined;
    const result = original && isDeepStrictEqual(canonicalJson(prior.get(path), codec), canonicalJson(document, codec)) ? original :
      Buffer.from(scaled && !hasCandidateWriter() ? serializeYaml(document, codec) :
        serializePublishedYaml(document, artifact, publicationBudget));
    total += result.length;
    if (scaled) publicationBudget.check('transaction.image_set_bytes', total, 'lower_bound', 'SYNC_LIMIT', 'Proposed image bytes.');
    else if (total > IMAGE_LIMIT) return limit('Proposed image bytes.');
    bytes.set(path, result);
  }
  return bytes;
}

export function verifyComparison(comparison: SourceComparison, snapshot: SourceSnapshot, inventory: SourceInventory, context: ProjectContext): void {
  if (!compatible(snapshot, inventory, context)) {
    if (comparison.status !== 'rereview_required' || comparison.changes.length) return uncertain();
    return;
  }
  if (comparison.status !== 'compared' || comparison.discovery_incomplete !== !inventory.complete) return uncertain();
  const old = new Map(snapshot.files.map(file => [file.path, file.hash]));
  const current = new Map(inventory.files.map(file => [file.path, file]));
  const paths = [...new Set([...old.keys(), ...current.keys()])].sort(compareText);
  if (paths.length !== comparison.changes.length) return uncertain();
  for (const [index, path] of paths.entries()) {
    const row = comparison.changes[index];
    const file = current.get(path);
    const before = old.get(path);
    if (row.path !== path || row.old_hash !== before || row.new_hash !== file?.hash) return uncertain();
    const expected = file?.read_status === 'hashed' ? (!before ? 'added' : before === file.hash ? 'unchanged' : 'modified') :
      file ? 'unresolved' : null;
    if (expected ? row.kind !== expected : row.kind !== 'deleted' && row.kind !== 'unresolved') return uncertain();
  }
}

export function validateRecordSet(records: LocatedRecord[]): LocatedRecord[] {
  return createKnowledgeIndex(records).all().sort((a, b) => compareText(a.path, b.path));
}

export function imageFingerprint(bytes: ReadonlyMap<string, Buffer>, hash: (body: Buffer) => string = hashBytes): Map<string, string> {
  return new Map([...bytes].map(([path, body]) => [path, hash(body)]));
}
