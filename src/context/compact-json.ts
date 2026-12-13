import type { OperationBudget } from '../resources/budget';
import { usesExpandedReportEnvelope } from '../resources/policy';

/** Exact sizing for trusted, bounded JSON without allocating an encoded string. */
export function compactJsonBytes(value: unknown, reserve: (cost: number) => boolean): number | null {
 if (!reserve(32)) return null;
 if (typeof value === 'string') {
  if (value.length > Math.floor(Number.MAX_SAFE_INTEGER / 12) || !reserve(12 * value.length)) return null;
  let bytes = 2 + Buffer.byteLength(value, 'utf8');
  for (let i = 0; i < value.length; i++) {
   const unit = value.charCodeAt(i);
   if (unit === 34 || unit === 92 || unit === 8 || unit === 9 || unit === 10 || unit === 12 || unit === 13) bytes++;
   else if (unit < 32) bytes += 5;
   else if (unit >= 0xd800 && unit <= 0xdfff) {
    const next = value.charCodeAt(i + 1);
    if (unit <= 0xdbff && next >= 0xdc00 && next <= 0xdfff) i++;
    else bytes += 3;
   }
  }
  return bytes;
 }
 if (value === null || typeof value === 'boolean') return value === false ? 5 : 4;
 if (typeof value === 'number') return String(value === 0 ? 0 : value).length;
 let bytes = 2;
 if (Array.isArray(value)) {
  for (let i = 0; i < value.length; i++) {
   if (!reserve(16)) return null;
   const member = compactJsonBytes(value[i], reserve);
   if (member === null) return null;
   bytes += member + (i === 0 ? 0 : 1);
  }
  return bytes;
 }
 // The object schemas have fixed small field counts. Arrays are handled one element at a time.
 const record = value as Record<string, unknown>;
 for (const key of Object.keys(record)) {
  const keyBytes = compactJsonBytes(key, reserve);
  if (keyBytes === null || !reserve(16)) return null;
  const member = compactJsonBytes(record[key], reserve);
  if (member === null) return null;
  bytes += keyBytes + 1 + member + (bytes === 2 ? 0 : 1);
 }
 return bytes;
}

/** Charge each sizing pass once to the operation, with a separate per-report bound. */
export function expandedReportSize(value: unknown, budget: OperationBudget, code: string): number {
 if (!usesExpandedReportEnvelope(budget.policy)) throw new Error('Invalid expanded report sizing request.');
 let work = 0;
 const size = compactJsonBytes(value, cost => {
  work += cost;
  budget.checkCeiling('work.codec_bytes', 512 * 1024 * 1024, work, 'lower_bound', code, 'Complete report processing work.');
  budget.charge('work.codec_bytes', cost, code, 'Complete report processing work.');
  return true;
 });
 if (size === null) throw new Error('Invalid expanded report sizing request.');
 return size;
}
