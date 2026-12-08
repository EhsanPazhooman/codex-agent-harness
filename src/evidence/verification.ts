import type { Evidence, Origin } from '../contracts/models';
import type { VerificationResult, VerificationWarning } from '../contracts/verification';
import { InfrastructureError } from '../infrastructure/errors';
import { serializeYaml } from '../infrastructure/yaml';
import { validateGraphEdge, validateKnowledgeRecord } from '../validation/validator';
import { validateSourceInventory } from '../source/state-validation';
import { evaluateEvidenceWithLookup, evaluateValidatedEvidence, type ReferenceLookup } from './freshness';
import { checkEvidenceBudget } from './budget';
import type { QueryBudget } from '../context/budget';
import { reserve, reserveUnits } from '../context/selection-work';
import type { ClaimEvaluation } from '../context/claim-types';

function boundEvidence(evidence: readonly Evidence[]): void {
 if (evidence.length === 0) return;
 checkEvidenceBudget(evidence);
 try { serializeYaml(evidence); } catch { throw new InfrastructureError('EVIDENCE_LIMIT', 'Evidence evaluation exceeds its resource limit.'); }
}

function resultFromFindings(evidence: readonly Evidence[], findings: VerificationResult['evidence']): VerificationResult {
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

function verify(evidence: Evidence[], inputInventory: unknown): VerificationResult {
 boundEvidence(evidence);
 return resultFromFindings(evidence, evaluateValidatedEvidence(evidence, validateSourceInventory(inputInventory)));
}

export interface PreparedObservation {
 reserveReference(path: string, hash: string): void;
 lookup: ReferenceLookup;
}

export interface OwnedClaimPlan {
 references: number;
 prepare(budget: QueryBudget, observations: () => PreparedObservation): () => Extract<ClaimEvaluation, {available: true}>;
}

// Six units per walk. Two original-byte guards, JSON quoting, YAML's quoted
// scan, enclosing collection inspection and assembly, CRLF normalization,
// and the final encoded byte count. Digests and schema literals are ASCII.
const ASCII_YAML_RATE = 8 * 6;
// Arbitrary strings can expand during quoting (up to 6 code units) and YAML
// multiline indentation (bounded by 12 at this evidence schema depth).
const TEXT_YAML_RATE = (3 + 6 + 4 * 12) * 6;
const ITEM_KEY_UNITS = 'kindpathhashresultdetailssymbolinputs'.length;
const INPUT_KEY_UNITS = 'pathhash'.length;

/** Only owner adapters supply the indexed readers. The plan exposes no owned payload. */
export function ownedEvidencePlan(length: number, references: number, read: (index: number) => Evidence,
 origins?: (index: number) => readonly Origin[]): OwnedClaimPlan {
 return {
  references,
  prepare(budget, observations) {
   const evidence: Evidence[] = [];
   let prepared: PreparedObservation | undefined;
   for (let i = 0; i < length; i++) {
    reserve(budget.charge(96));
    const item = read(i);
    // Container work is separate from all scalar and key occurrences.
    reserve(budget.charge(384));
    reserveUnits(budget, ITEM_KEY_UNITS, ASCII_YAML_RATE);
    for (const value of [item.kind, item.result, item.hash])
     reserveUnits(budget, value.length, ASCII_YAML_RATE);
    for (const value of [item.details, item.symbol ?? '', item.path])
     reserveUnits(budget, value.length, TEXT_YAML_RATE);
    prepared ??= observations();
    prepared.reserveReference(item.path, item.hash);
    for (const reference of item.inputs ?? []) {
     reserve(budget.charge(96));
     reserveUnits(budget, INPUT_KEY_UNITS, ASCII_YAML_RATE);
     reserveUnits(budget, reference.path.length, TEXT_YAML_RATE);
     reserveUnits(budget, reference.hash.length, ASCII_YAML_RATE);
     prepared.reserveReference(reference.path, reference.hash);
    }
    evidence.push(item);
   }
   return () => {
    boundEvidence(evidence);
    const lookup = prepared?.lookup ?? (() => {throw new InfrastructureError('INVALID_CONTRACT', 'Missing owned observation lookup.');});
    const evaluation = resultFromFindings(evidence, evaluateEvidenceWithLookup(evidence, lookup));
    return {
     available: true, status: evaluation.status, warnings: [...evaluation.warnings],
     evidence: evaluation.evidence.map((finding, i) => {
      const item = evidence[i];
      return {...finding, kind: item.kind, result: item.result,
       paths: finding.paths.map((path, j) => {
        if (path.reason === 'outside_scope') return path;
        const reference = j === 0 ? item : item.inputs![j - 1];
        return {...path, path: reference.path, hash: reference.hash};
       }),
       ...(origins ? {origins: [...origins(i)]} : {}),
      };
     }),
    };
   };
  },
 };
}
/** Caller must establish observation context and association with the current claim. */
export function verifyKnowledgeRecord(input: unknown, inputInventory: unknown): VerificationResult {
 return verify(validateKnowledgeRecord(input).evidence, inputInventory);
}
/** Relation and origin do not themselves establish verification. */
export function verifyGraphEdge(input: unknown, inputInventory: unknown): VerificationResult {
 return verify(validateGraphEdge(input).evidence, inputInventory);
}
