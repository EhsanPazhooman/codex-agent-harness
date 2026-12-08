import { InfrastructureError } from '../infrastructure/errors';
import type { OperationBudget } from '../resources/budget';
export const QUERY_WORK_LIMIT = 32 * 1024 * 1024;
export const RESULT_BYTE_LIMIT = 1024 * 1024;
export const CANDIDATE_LIMIT = 100;
function invalid(): never { throw new InfrastructureError('INVALID_CONTRACT', 'Invalid query accounting.'); }
function natural(n:number):void { if (!Number.isSafeInteger(n) || n < 0) invalid(); }
/** Logical costs use UTF-16 lengths; reserve before the associated operation. */
export class QueryBudget {
 private used = 0;
 constructor(private readonly evidence?: OperationBudget) {}
 get work(): number { return this.used; }
 private get maximum(): number { return this.evidence?.limit('work.candidate_evidence') ?? QUERY_WORK_LIMIT; }
 charge(amount:number):boolean {
  natural(amount);
  if (this.evidence) this.evidence.charge('work.candidate_evidence', amount, 'EVIDENCE_LIMIT', 'Candidate evidence work exceeds its limit.');
  else if (amount > this.maximum - this.used) return false;
  this.used += amount;
  return true;
 }
 /** Inspection and UTF-8/JSON scans reserve 6 bytes per code unit. */
 inspection(units:number):boolean { natural(units); return units > Math.floor(this.maximum/6) ? false : this.charge(units*6); }
 /** Lowercase reserves 24 bytes per input code unit, including expansion and scanning. */
 lowercase(units:number):boolean { natural(units); return units > Math.floor(this.maximum/24) ? false : this.charge(units*24); }
 /** Comparison reserves 6 times the sum of input code units. */
 comparison(left:number,right:number):boolean { natural(left); natural(right); if (left > this.maximum || right > this.maximum-left) return false; return this.inspection(left+right); }
 /** Naive search upper bound: inspect each needle unit at every possible position. */
 search(haystack:number,needle:number):boolean {
  natural(haystack); natural(needle);
  const maxUnits = Math.floor(this.maximum / 6);
  if (haystack > maxUnits || needle > maxUnits - haystack) return false;
  const base = haystack + needle;
  const positions = Math.max(0, haystack-needle+1);
  if (needle !== 0 && positions > Math.floor((maxUnits-base) / needle)) return false;
  const comparisons = positions * needle;
  return this.inspection(base+comparisons);
 }
}
export function admitsBytes(current:number, addition:number):boolean { natural(current); natural(addition); return current <= RESULT_BYTE_LIMIT && addition <= RESULT_BYTE_LIMIT-current; }
/** Exact compact JSON string bytes including quotes. Input is a trusted primitive string. */
export function jsonStringBytes(text:string, budget:QueryBudget):number | null {
 if (typeof text !== 'string') return invalid();
 if (!budget.inspection(text.length)) return null;
 let size=2;
 for (let i=0;i<text.length;i++) {
  const c=text.charCodeAt(i);
  if (c === 34 || c === 92 || c === 8 || c === 9 || c === 10 || c === 12 || c === 13) size+=2;
  else if (c < 32 || (c >= 0xd800 && c <= 0xdfff && !(c <= 0xdbff && i+1<text.length && text.charCodeAt(i+1)>=0xdc00 && text.charCodeAt(i+1)<=0xdfff))) size+=6;
  else if (c >= 0xd800 && c <= 0xdbff) { size+=4; i++; }
  else size += c < 0x80 ? 1 : c < 0x800 ? 2 : 3;
 }
 return size;
}
/** Caller supplies the exact bytes for an already bounded envelope and each candidate projection. */
export class ResultAdmission {
 private countValue=0;
 private bytesValue:number;
 constructor(envelopeBytes:number) { natural(envelopeBytes); if (!admitsBytes(0,envelopeBytes)) throw new InfrastructureError('CONTEXT_LIMIT','Result envelope exceeds its limit.'); this.bytesValue=envelopeBytes; }
 get count():number { return this.countValue; }
 get bytes():number { return this.bytesValue; }
 admit(candidateBytes:number): 'admitted'|'candidate_limit'|'result_bytes' {
  natural(candidateBytes);
  if (this.countValue === CANDIDATE_LIMIT) return 'candidate_limit';
  const separator = this.countValue === 0 ? 0 : 1;
  if (!admitsBytes(this.bytesValue, separator) || !admitsBytes(this.bytesValue+separator,candidateBytes)) return 'result_bytes';
  this.bytesValue+=separator+candidateBytes; this.countValue++; return 'admitted';
 }
}
