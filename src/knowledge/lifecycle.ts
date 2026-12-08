import { createHash } from 'node:crypto';
import { TRANSITIONS, type RecordModels } from '../contracts/models';
import { serializeYaml } from '../infrastructure/yaml';
import { validateKnowledgeForPersistence, validateKnowledgeRecordType } from '../validation/validator';
import { verifyKnowledgeRecord } from '../evidence/verification';
import { activeCandidateBudget } from '../resources/transaction-admission';
import { ResourceLimitError } from '../resources/policy';

export type Requirement = RecordModels['requirement'];
export type DecisionKind = 'approval' | 'implementation' | 'verification' | 'correction' | 'deprecation';
export interface ChangeDecision { kind: DecisionKind; previous: string; proposed: string; reason: string }
export type CandidateResult = { ok: true; previous: Requirement; candidate: Requirement; decisions: ChangeDecision[] } | { ok: false; reason: string };

/** Fixed shallow shape; never traverses or coerces caller-provided field values. */
function readDecisions(input: unknown): ChangeDecision[] | undefined {
 if (!Array.isArray(input) || Object.getPrototypeOf(input) !== Array.prototype || input.length > 10 || Object.getOwnPropertySymbols(input).length || Object.getOwnPropertyNames(input).length !== input.length + 1) return undefined;
 const result: ChangeDecision[] = []; const seen = new Set<string>();
 for (let i=0;i<input.length;i++) {
  const item=Object.getOwnPropertyDescriptor(input,String(i)); if (!item || !item.enumerable || !('value' in item)) return undefined;
  const value=item.value;
  if (!value || typeof value !== 'object' || Array.isArray(value) || (Object.getPrototypeOf(value)!==Object.prototype && Object.getPrototypeOf(value)!==null) || Object.getOwnPropertySymbols(value).length) return undefined;
  const keys=Object.getOwnPropertyNames(value);
  if (keys.length!==4 || keys.some(k=>k!=='kind' && k!=='previous' && k!=='proposed' && k!=='reason')) return undefined;
  const field=(name:string): unknown => { const d=Object.getOwnPropertyDescriptor(value,name); return d && d.enumerable && 'value' in d ? d.value : undefined; };
  const kind=field('kind'),previous=field('previous'),proposed=field('proposed'),reason=field('reason');
  if (typeof kind!=='string' || !['approval','implementation','verification','correction','deprecation'].includes(kind) || seen.has(kind) || typeof previous!=='string' || previous.length!==71 || !/^sha256:[0-9a-f]{64}$/.test(previous) || typeof proposed!=='string' || proposed.length!==71 || !/^sha256:[0-9a-f]{64}$/.test(proposed) || typeof reason!=='string' || reason.length>4096 || !reason.trim()) return undefined;
  seen.add(kind);result.push({kind:kind as DecisionKind,previous,proposed,reason});
 }
 return result;
}

/** Hashes the entire validated record, including status and evidence. */
export function requirementFingerprint(input: unknown): string {
 const record = validateKnowledgeRecordType('requirement', input);
 return 'sha256:' + createHash('sha256').update(serializeYaml(record), 'utf8').digest('hex');
}

/** Conditional on caller-established authorization and semantic review; never persists. */
export function validateRequirementChange(previousInput: unknown, proposedInput: unknown, decisionInput: unknown, inventory?: unknown): CandidateResult {
 try {
  const decisions=readDecisions(decisionInput);
  if (!decisions) return {ok:false, reason:'invalid_decisions'};
  const previous = validateKnowledgeRecordType('requirement', previousInput);
  const candidate = validateKnowledgeRecordType('requirement', validateKnowledgeForPersistence(proposedInput));
  if (previous.id !== candidate.id) return {ok:false, reason:'identity_changed'};
  const p = requirementFingerprint(previous), c = requirementFingerprint(candidate);
  if (decisions.some(d=>d.previous!==p || d.proposed!==c)) return {ok:false, reason:'invalid_decisions'};
  const has = (kind: DecisionKind) => decisions.some(d => d.kind === kind);
  const claim = (r: Requirement) => JSON.stringify([r.id,r.type,r.schema_version,r.title,r.description,r.acceptance_criteria]);
  const changed = claim(previous) !== claim(candidate);
  if (previous.status !== 'draft' && changed) {
   if (candidate.status !== 'approved' || !has('approval')) return {ok:false, reason:'revision_requires_approval'};
   if (previous.status === 'deprecated') return {ok:false, reason:'invalid_transition'};
   if ((previous.status === 'implemented' || previous.status === 'verified') && !has('correction')) return {ok:false, reason:'correction_required'};
   if (candidate.evidence.length) return {ok:false, reason:'revision_requires_evidence_review'};
   return {ok:true, previous, candidate, decisions};
  }
  if (previous.status !== candidate.status) {
   if (!TRANSITIONS[previous.status].includes(candidate.status)) return {ok:false, reason:'invalid_transition'};
   if (previous.status === 'draft' && !has('approval')) return {ok:false, reason:'approval_required'};
   if (candidate.status === 'deprecated' && !has('deprecation')) return {ok:false, reason:'deprecation_required'};
   if ((previous.status === 'implemented' && candidate.status === 'approved') || (previous.status === 'verified' && (candidate.status === 'approved' || candidate.status === 'implemented'))) if (!has('correction')) return {ok:false, reason:'correction_required'};
   if (candidate.status === 'implemented' && previous.status === 'approved' || candidate.status === 'verified') {
    const kind = candidate.status === 'implemented' ? 'implementation' : 'verification';
    if (!has(kind)) return {ok:false, reason:'review_required'};
    const result = verifyKnowledgeRecord(candidate, inventory);
    if (result.status !== 'verified' || !candidate.evidence.some((e,i) => e.result === 'supports' && result.evidence[i].freshness === 'fresh' && (kind !== 'implementation' || e.kind === 'source_review' || e.kind === 'ddl_review'))) return {ok:false, reason:'evidence_insufficient'};
   }
  }
  return {ok:true, previous, candidate, decisions};
 } catch (error) {
  if (activeCandidateBudget() && error instanceof ResourceLimitError) throw error;
  return {ok:false, reason:'invalid_input'};
 }
}
