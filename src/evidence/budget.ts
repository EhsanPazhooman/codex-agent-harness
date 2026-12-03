import { InfrastructureError } from '../infrastructure/errors';
import { YAML_MAX_BYTES } from '../infrastructure/yaml';

/** Includes the primary path and each input, even when references repeat. */
export const MAX_EVIDENCE_REFERENCES = 1000;
/** Aggregate admission is checked before per-claim work and counter mutation. */
export function admitsAggregateReferences(current: number, addition: number, limit: number): boolean {
 return addition <= limit - current;
}
function limit(): never { throw new InfrastructureError('EVIDENCE_LIMIT', 'Evidence evaluation exceeds its resource limit.'); }

/**
 * Internal only: input must already be a canonicalJson clone or a validated copy.
 * Counts UTF-8 bytes of every string value and object key in every occurrence.
 * This is a conservative early allocation guard, not the serialized YAML size.
 */
export function checkEvidenceBudget(items: readonly unknown[]): void {
 let references = 0;
 for (const item of items) {
  references++;
  if (item && typeof item === 'object' && !Array.isArray(item)) {
   const inputs = (item as {inputs?: unknown}).inputs;
   if (Array.isArray(inputs)) references += inputs.length;
  }
  if (references > MAX_EVIDENCE_REFERENCES) limit();
 }
 let bytes = 0;
 const add = (value: string): void => { bytes += Buffer.byteLength(value, 'utf8'); if (bytes > YAML_MAX_BYTES) limit(); };
 const visit = (value: unknown): void => {
  if (typeof value === 'string') add(value);
  else if (Array.isArray(value)) { for (const entry of value) visit(entry); }
  else if (value && typeof value === 'object') {
   for (const [key, entry] of Object.entries(value)) { add(key); visit(entry); }
  }
 };
 visit(items);
}
