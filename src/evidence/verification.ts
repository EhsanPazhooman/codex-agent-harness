import type { Evidence } from '../contracts/models';
import type { VerificationResult, VerificationWarning } from '../contracts/verification';
import { InfrastructureError } from '../infrastructure/errors';
import { serializeYaml } from '../infrastructure/yaml';
import { validateGraphEdge, validateKnowledgeRecord } from '../validation/validator';
import { validateSourceInventory } from '../source/state-validation';
import { evaluateValidatedEvidence } from './freshness';
import { checkEvidenceBudget } from './budget';

function verify(evidence: Evidence[], inputInventory: unknown): VerificationResult {
 checkEvidenceBudget(evidence);
 try { serializeYaml(evidence); } catch { throw new InfrastructureError('EVIDENCE_LIMIT', 'Evidence evaluation exceeds its resource limit.'); }
 const findings = evaluateValidatedEvidence(evidence, validateSourceInventory(inputInventory));
 const has = (result: Evidence['result'], fresh = true): boolean => evidence.some((e, i) => e.result === result && (findings[i].freshness === 'fresh') === fresh);
 const status = has('refutes') ? 'contradicted' : has('supports') ? 'verified' : has('partial') ? 'partially_verified' : evidence.some((e, i) => e.result !== 'inconclusive' && findings[i].freshness !== 'fresh') ? 'stale' : 'unverified';
 const warnings: VerificationWarning[] = [];
 for (const [i, finding] of findings.entries()) {
  if (finding.freshness === 'stale') warnings.push({code:'stale_evidence', evidence_index:i});
  if (finding.freshness === 'unknown') warnings.push({code:'unknown_evidence', evidence_index:i});
  if (evidence[i].result === 'inconclusive') warnings.push({code:'inconclusive_evidence', evidence_index:i});
  if (evidence[i].kind === 'test_run' || evidence[i].kind === 'runtime_observation') warnings.push({code:'local_bytes_only', evidence_index:i});
 }
 if (evidence.some(e => e.result === 'refutes') && evidence.some(e => e.result === 'supports' || e.result === 'partial')) warnings.push({code:'conflicting_evidence'});
 return {status, evidence:findings, warnings};
}

/** Caller must establish observation context and association with the current claim. */
export function verifyKnowledgeRecord(input: unknown, inputInventory: unknown): VerificationResult {
 return verify(validateKnowledgeRecord(input).evidence, inputInventory);
}
/** Relation and origin do not themselves establish verification. */
export function verifyGraphEdge(input: unknown, inputInventory: unknown): VerificationResult {
 return verify(validateGraphEdge(input).evidence, inputInventory);
}
