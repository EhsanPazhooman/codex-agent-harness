import type { Evidence } from '../contracts/models';
import type { SourceFileObservation, SourceInventory } from '../contracts/source';
import type { EvidenceFinding, PathFinding } from '../contracts/verification';
import { InfrastructureError } from '../infrastructure/errors';
import { sourceDecision } from '../infrastructure/scope';
import { canonicalJson, serializeYaml } from '../infrastructure/yaml';
import { validateEvidence } from '../validation/validator';
import { validateSourceInventory } from '../source/state-validation';
import { checkEvidenceBudget } from './budget';
export { MAX_EVIDENCE_REFERENCES } from './budget';

/** Maximum number of main and input references combined, including duplicates. */
function limit(): never { throw new InfrastructureError('EVIDENCE_LIMIT', 'Evidence evaluation exceeds its resource limit.'); }

export type ReferenceLookup = (path: string, hash: string, index: number) => PathFinding;

/** Shared observation and scope decision for the legacy and owned paths. */
export function referenceLookup(scope: SourceInventory['scope'], observations: ReadonlyMap<string, SourceFileObservation>): ReferenceLookup {
 return (path, hash, reference_index) => {
  if (!sourceDecision(path, scope).allowed) return {reference_index, freshness:'unknown', reason:'outside_scope'};
  const observation = observations.get(path);
  if (!observation) return {reference_index, freshness:'unknown', reason:'not_observed'};
  if (observation.read_status !== 'hashed') return {reference_index, freshness:'unknown', reason:observation.read_status};
  return observation.hash === hash
   ? {reference_index, freshness:'fresh', reason:'hash_match'}
   : {reference_index, freshness:'stale', reason:'hash_mismatch'};
 };
}

export function evaluateEvidenceWithLookup(items: readonly Evidence[], lookup: ReferenceLookup): EvidenceFinding[] {
 return items.map((e, evidence_index) => {
  const refs = [{path:e.path, hash:e.hash}, ...(e.inputs ?? [])];
  const paths = refs.map((ref, reference_index) => lookup(ref.path, ref.hash, reference_index));
  const freshness = paths.some(p => p.freshness === 'stale') ? 'stale' : paths.some(p => p.freshness === 'unknown') ? 'unknown' : 'fresh';
  return {evidence_index, freshness, paths};
 });
}

/** Internal operation over already validated copies. */
export function evaluateValidatedEvidence(items: readonly Evidence[], inventory: SourceInventory): EvidenceFinding[] {
 const observations = new Map(inventory.files.map(f => [f.path, f]));
 return evaluateEvidenceWithLookup(items, referenceLookup(inventory.scope, observations));
}

/** Validate a bounded array and evaluate it against a single validated inventory. */
export function evaluateEvidenceCollection(input: unknown, inputInventory: unknown): EvidenceFinding[] {
 let copy: unknown;
 try { copy = canonicalJson(input); } catch { return limit(); }
 if (!Array.isArray(copy)) throw new InfrastructureError('INVALID_CONTRACT', 'Evidence collection validation failed.');
 checkEvidenceBudget(copy);
 const items = copy.map(validateEvidence);
 try { serializeYaml(items); } catch { return limit(); }
 return evaluateValidatedEvidence(items, validateSourceInventory(inputInventory));
}

/** Validate and evaluate one item; its evidence index is zero. */
export function evaluateEvidenceFreshness(input: unknown, inputInventory: unknown): EvidenceFinding {
 const evidence = validateEvidence(input);
 checkEvidenceBudget([evidence]);
 // Bound bytes as well as structural size, consistently with persistent data.
 try { serializeYaml(evidence); } catch { return limit(); }
 return evaluateValidatedEvidence([evidence], validateSourceInventory(inputInventory))[0];
}
