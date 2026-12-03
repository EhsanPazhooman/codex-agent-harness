import { makeIdentity, parseIdentity } from '../contracts/identities';
import type { Lifecycle, NodeKind } from '../contracts/models';
import { InfrastructureError } from '../infrastructure/errors';
import { normalizeRelative } from '../infrastructure/paths';
import { isBinary } from '../infrastructure/scope';
import { CANDIDATE_LIMIT, type QueryBudget } from './budget';
import { contextCatalogEntry, selectionAvailability, selectionCatalogSize, selectionNode, selectionSourceDecision } from './owned';
import { validateTargetQuery, type TargetQuery } from './query';
import { reserve, reserveUnits, workRefused } from './selection-work';

const keywordReasons = ['id_exact', 'title_exact', 'title_substring', 'description_substring'] as const;
type KeywordReason = typeof keywordReasons[number];
type MatchReason = KeywordReason | 'id' | 'path' | 'symbol';
type UnavailableReason = 'query_limit' | 'work_limit' | 'outside_scope' | 'unsupported_source' | 'source_unavailable';
type Entry = NonNullable<ReturnType<typeof contextCatalogEntry>>;
export interface SelectionCandidate {
 id: string;
 kind: NodeKind;
 lifecycle?: Lifecycle;
 matchedBy: MatchReason[];
 idSelectable: boolean;
}
export interface SelectionOutcome {
 status: 'resolved' | 'ambiguous' | 'not_found' | 'unavailable';
 candidates: SelectionCandidate[];
 totalMatches: number | null;
 selectionComplete: boolean;
 reasons: (UnavailableReason | 'not_observed' | 'candidate_limit')[];
 work: number;
}

const emptyBytes = new Uint8Array(0);
const controls = /[\x00-\x1f\x7f-\x9f]/;
function invalid(): never { throw new InfrastructureError('INVALID_CONTRACT', 'Invalid target query.'); }
function inconsistent(): never { throw new Error('Inconsistent query context owner.'); }
function validated<T>(operation: () => T, code: string): T {
 try { return operation(); }
 catch (error) {
  if (error instanceof InfrastructureError && error.code === code) return invalid();
  throw error;
 }
}

function sourceEligibility(handle: unknown, path: string, budget: QueryBudget):
 { id: string } | { reason: UnavailableReason | 'not_observed' } {
 reserveUnits(budget, path.length, 64);
 validated(() => normalizeRelative(path), 'UNSAFE_RELATIVE_PATH');
 const decision = selectionSourceDecision(handle, path, budget);
 if (!decision.allowed) {
  switch (decision.reason) {
   case 'mandatory security exclusion': return invalid();
   case 'development exclusion': case 'configured exclusion': case 'not included': return {reason:'outside_scope'};
   default: return inconsistent();
  }
 }
 reserve(budget.charge(64));
 reserveUnits(budget, path.length, 8);
 if (isBinary(emptyBytes, path)) return {reason:'unsupported_source'};
 reserveUnits(budget, path.length + 5, 64);
 const id = makeIdentity('source_file', path);
 const availability = selectionAvailability(handle, id, budget);
 switch (availability) {
  case 'available': return {id};
  case 'unavailable': return {reason:'source_unavailable'};
  case 'unknown': return {reason:'not_observed'};
  default: return inconsistent();
 }
}

function project(entry: Entry, reasons: MatchReason[], budget: QueryBudget): SelectionCandidate {
 reserve(budget.charge(32 + 8 * reasons.length));
 let idSelectable = false;
 if (entry.id.length <= 4096) {
  reserveUnits(budget, entry.id.length, 12);
  // The graph builder already established identity canonicality and Unicode validity.
  idSelectable = Buffer.byteLength(entry.id, 'utf8') <= 4096 && !controls.test(entry.id);
 }
 return {id:entry.id,kind:entry.kind,matchedBy:reasons,idSelectable,
  ...(entry.lifecycle === undefined ? {} : {lifecycle:entry.lifecycle})};
}

function compare(left: string, right: string, budget: QueryBudget): number {
 reserve(budget.comparison(left.length, right.length));
 return left < right ? -1 : left > right ? 1 : 0;
}

function exactEntry(handle: unknown, id: string, size: number, budget: QueryBudget): Entry | undefined {
 const node = selectionNode(handle, id, budget);
 if (!node || node.kind !== 'requirement') return node;
 // Only requirements need catalog metadata for exact selection. The owner sorted IDs at construction.
 let low = 0, high = size;
 while (low < high) {
  const offset = low + Math.floor((high - low) / 2);
  reserve(budget.charge(24));
  const entry = contextCatalogEntry(handle, offset) ?? inconsistent();
  const order = compare(entry.id, id, budget);
  if (order === 0) return entry;
  if (order < 0) low = offset + 1;
  else high = offset;
 }
 return inconsistent();
}

function lower(value: string, budget: QueryBudget): string {
 reserve(budget.lowercase(value.length));
 return value.toLowerCase();
}
function contains(value: string, needle: string, budget: QueryBudget): boolean {
 reserve(budget.search(value.length, needle.length));
 return value.includes(needle);
}
function matchKeyword(entry: Entry, needle: string, budget: QueryBudget): KeywordReason[] {
 const reasons: KeywordReason[] = [];
 if (compare(lower(entry.id, budget), needle, budget) === 0) reasons.push('id_exact');
 const title = lower(entry.title!, budget);
 if (compare(title, needle, budget) === 0) reasons.push('title_exact');
 else if (contains(title, needle, budget)) reasons.push('title_substring');
 if (contains(lower(entry.description!, budget), needle, budget)) reasons.push('description_substring');
 return reasons;
}

function retainKeyword(best: SelectionCandidate[], entry: Entry, reasons: KeywordReason[], budget: QueryBudget): void {
 const rank = keywordReasons.indexOf(reasons[0]);
 let low = 0, high = best.length;
 while (low < high) {
  const middle = low + Math.floor((high - low) / 2);
  reserve(budget.charge(16));
  const other = best[middle];
  const order = rank - keywordReasons.indexOf(other.matchedBy[0] as KeywordReason);
  if ((order || compare(entry.id, other.id, budget)) < 0) high = middle;
  else low = middle + 1;
 }
 if (low >= CANDIDATE_LIMIT) return;
 reserve(budget.charge(16 + 8 * (best.length - low)));
 if (best.length === CANDIDATE_LIMIT) best.pop();
 best.splice(low, 0, project(entry, reasons, budget));
}

function scan(handle: unknown, query: Extract<TargetQuery,{kind:'symbol'|'keyword'}>, size: number, budget: QueryBudget) {
 const candidates: SelectionCandidate[] = [];
 let totalMatches = 0;
 const needle = query.kind === 'keyword' ? lower(query.text, budget) : undefined;
 for (let offset = 0; offset < size; offset++) {
  reserve(budget.charge(24));
  const entry = contextCatalogEntry(handle, offset) ?? inconsistent();
  if (query.kind === 'symbol') {
   if (entry.kind !== 'symbol' || compare(entry.detail!, query.name, budget) !== 0) continue;
   if (query.path !== undefined && compare(entry.path!, query.path, budget) !== 0) continue;
   totalMatches++;
   if (candidates.length < CANDIDATE_LIMIT) candidates.push(project(entry, ['symbol'], budget));
  } else if (entry.title !== undefined) {
   const reasons = matchKeyword(entry, needle!, budget);
   if (!reasons.length) continue;
   totalMatches++;
   retainKeyword(candidates, entry, reasons, budget);
  }
 }
 return {candidates,totalMatches};
}

/** Internal selection phase. A4 continues with the very same budget instance. */
export function selectContextTarget(handle: unknown, input: unknown, budget: QueryBudget): SelectionOutcome {
 const size = selectionCatalogSize(handle);
 const unavailable = (reason: UnavailableReason): SelectionOutcome =>
  ({status:'unavailable',candidates:[],totalMatches:null,selectionComplete:false,reasons:[reason],work:budget.work});
 function finish(candidates: SelectionCandidate[], totalMatches: number): SelectionOutcome {
  const selectionComplete = totalMatches <= CANDIDATE_LIMIT;
  return {candidates,totalMatches,selectionComplete,work:budget.work,
   status:totalMatches === 0 ? 'not_found' : totalMatches === 1 ? 'resolved' : 'ambiguous',
   reasons:totalMatches === 0 ? ['not_observed'] : selectionComplete ? [] : ['candidate_limit']};
 }
 try {
  const validatedQuery = validateTargetQuery(input, budget);
  if (!validatedQuery.available) return unavailable(validatedQuery.reason);
  reserve(budget.charge(32));
  const {query} = validatedQuery;
  let sourceFile: string | undefined;
  let sourcePath = query.kind === 'path' || query.kind === 'symbol' ? query.path : undefined;
  if (query.kind === 'id') {
   reserveUnits(budget, query.id.length, 64);
   sourcePath = validated(() => parseIdentity(query.id), 'INVALID_IDENTITY').path;
  }
  if (sourcePath !== undefined) {
   const eligible = sourceEligibility(handle, sourcePath, budget);
   if ('reason' in eligible) return eligible.reason === 'not_observed' ? finish([], 0) : unavailable(eligible.reason);
   sourceFile = eligible.id;
  }
  if (query.kind === 'id' || query.kind === 'path') {
   const id = query.kind === 'id' ? query.id : sourceFile!;
   const entry = exactEntry(handle, id, size, budget);
   if (!entry && (query.kind === 'path' || sourceFile === id)) return inconsistent();
   return entry ? finish([project(entry, [query.kind], budget)], 1) : finish([], 0);
  }
  const {candidates,totalMatches} = scan(handle, query, size, budget);
  return finish(candidates,totalMatches);
 } catch (error) {
  if (error === workRefused) return unavailable('work_limit');
  throw error;
 }
}
