import { types } from 'node:util';
import { InfrastructureError } from '../infrastructure/errors';
import { isWellFormedText } from '../contracts/identities';
import { QueryBudget } from './budget';
import { isKnownExotic } from './exotic';

export type TargetQuery = {kind:'id'; id:string} | {kind:'path'; path:string} | {kind:'symbol'; name:string; path?:string} | {kind:'keyword'; text:string};
export type QueryValidation = {available:true; query:TargetQuery} | {available:false; reason:'query_limit'|'work_limit'};
function invalid(): never { throw new InfrastructureError('INVALID_CONTRACT', 'Invalid target query.'); }

/** Validate only the input shape and text. Identity and path semantics belong to later packages. */
export function validateTargetQuery(input: unknown, budget: QueryBudget): QueryValidation {
 if (input === null || typeof input !== 'object' || types.isProxy(input)) return invalid();
 if (Array.isArray(input)) return invalid();
 const proto = Object.getPrototypeOf(input);
 if (proto !== Object.prototype && proto !== null) return invalid();
 if (Object.getOwnPropertySymbols(input).length) return invalid();
 if (isKnownExotic(input)) return invalid();
 const names = Object.getOwnPropertyNames(input);
 if (names.length < 2 || names.length > 3) return invalid();
 const kindDescriptor = Object.getOwnPropertyDescriptor(input, 'kind');
 if (!kindDescriptor || !kindDescriptor.enumerable || !('value' in kindDescriptor)) return invalid();
 const kind = kindDescriptor.value;
 if (kind !== 'id' && kind !== 'path' && kind !== 'symbol' && kind !== 'keyword') return invalid();
 const required = kind === 'id' ? 'id' : kind === 'path' ? 'path' : kind === 'symbol' ? 'name' : 'text';
 if (!names.includes(required) || names.some(n => n !== 'kind' && n !== required && !(kind === 'symbol' && n === 'path'))) return invalid();
 const values: Record<string, unknown> = Object.create(null);
 for (const name of names) {
  if (name === 'kind') continue;
  const d = Object.getOwnPropertyDescriptor(input, name);
  if (!d || !d.enumerable || !('value' in d)) return invalid();
  values[name] = d.value;
 }
 const keys = kind === 'symbol' && Object.hasOwn(values, 'path') ? [required, 'path'] : [required];
 // Establish shape, scalar types and emptiness for every field before limits.
 for (const key of keys) {
  if (typeof values[key] !== 'string' || (values[key] as string).length === 0) return invalid();
 }
 for (const key of keys) {
  const value = values[key] as string;
  if (value.length > 4096) return {available:false, reason:'query_limit'};
  if (!budget.inspection(value.length)) return {available:false, reason:'work_limit'};
  if (Buffer.byteLength(value, 'utf8') > 4096) return {available:false, reason:'query_limit'};
  if (!budget.inspection(value.length * 3)) return {available:false, reason:'work_limit'};
  if (!isWellFormedText(value) || /[\x00-\x1f\x7f-\x9f]/.test(value)) return invalid();
 }
 if (kind === 'keyword' && /^\s*$/u.test(values.text as string)) return invalid();
 if (kind === 'id') return {available:true, query:{kind,id:values.id as string}};
 if (kind === 'path') return {available:true, query:{kind,path:values.path as string}};
 if (kind === 'keyword') return {available:true, query:{kind,text:values.text as string}};
 return {available:true, query:Object.hasOwn(values,'path') ? {kind,name:values.name as string,path:values.path as string} : {kind,name:values.name as string}};
}
