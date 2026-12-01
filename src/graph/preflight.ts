import { InfrastructureError } from '../infrastructure/errors';

/** Preflight the shared structural limits without evaluating caller accessors. */
export function preflightStructure(input: unknown, maxBytes?: number): void {
 let count=0, bytes=0;
 function charge(text: string): void { if (maxBytes !== undefined && (bytes += Buffer.byteLength(text, 'utf8')) > maxBytes) throw new InfrastructureError('YAML_LIMIT','Graph input exceeds its byte limit.'); }
 const ancestors=new Set<object>();
 function visit(value: unknown, depth: number): void {
  if (++count > 10000 || depth > 64) throw new InfrastructureError('GRAPH_LIMIT','Graph input exceeds its resource limit.');
  if (typeof value === 'string') { charge(value); return; }
  if (value === null || typeof value !== 'object') return;
  if (ancestors.has(value)) throw new InfrastructureError('INVALID_CONTRACT','Invalid graph input.');
  ancestors.add(value);
  const array=Array.isArray(value);
  const proto=Object.getPrototypeOf(value);
  if (array ? proto !== Array.prototype : proto !== Object.prototype && proto !== null) throw new InfrastructureError('INVALID_CONTRACT','Invalid graph input.');
  if (Object.getOwnPropertySymbols(value).length) throw new InfrastructureError('INVALID_CONTRACT','Invalid graph input.');
  const names=Object.getOwnPropertyNames(value);
  if (array && names.length !== value.length+1) throw new InfrastructureError('INVALID_CONTRACT','Invalid graph input.');
  for (const name of names) {
   if (array && name === 'length') continue;
   if (!array && (++count > 10000 || depth+1 > 64)) throw new InfrastructureError('GRAPH_LIMIT','Graph input exceeds its resource limit.');
   if (!array) charge(name);
   const d=Object.getOwnPropertyDescriptor(value,name);
   if (!d || !d.enumerable || !('value' in d)) throw new InfrastructureError('INVALID_CONTRACT','Invalid graph input.');
   visit(d.value,depth+1);
  }
  ancestors.delete(value);
 }
 visit(input,0);
}
