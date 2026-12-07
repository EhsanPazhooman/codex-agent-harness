import { InfrastructureError } from '../infrastructure/errors';
import { types } from 'node:util';
import { OperationBudget } from '../resources/budget';
import { artifactResource, type YamlArtifact } from '../resources/policy';

/** Preflight the shared structural limits without evaluating caller accessors. */
export function preflightStructure(input: unknown, maxBytes?: number, artifact: YamlArtifact = 'semantic_graph',
 budget = new OperationBudget('artifact.validate')): void {
 let count=0, bytes=0;
 const message = 'Graph input exceeds its resource limit.';
 function structure(depth: number): void {
  budget.check(artifactResource(artifact, 'structured_nodes'), ++count, 'lower_bound', 'GRAPH_LIMIT', message);
  budget.check(artifactResource(artifact, 'depth'), depth, 'lower_bound', 'GRAPH_LIMIT', message);
  budget.charge('work.structured_visits', 1, 'GRAPH_LIMIT', message);
 }
 function charge(text: string): void { if (maxBytes !== undefined && (bytes += Buffer.byteLength(text, 'utf8')) > maxBytes) throw new InfrastructureError('YAML_LIMIT','Graph input exceeds its byte limit.'); }
 const ancestors=new Set<object>();
 function visit(value: unknown, depth: number): void {
  structure(depth);
  if (typeof value === 'string') { charge(value); return; }
  if (value === null || typeof value !== 'object') return;
  if (types.isProxy(value) || ancestors.has(value)) throw new InfrastructureError('INVALID_CONTRACT','Invalid graph input.');
  ancestors.add(value);
  const array=Array.isArray(value);
  const proto=Object.getPrototypeOf(value);
  if (array ? proto !== Array.prototype : proto !== Object.prototype && proto !== null) throw new InfrastructureError('INVALID_CONTRACT','Invalid graph input.');
  if (Object.getOwnPropertySymbols(value).length) throw new InfrastructureError('INVALID_CONTRACT','Invalid graph input.');
  const names=Object.getOwnPropertyNames(value);
  if (array && names.length !== value.length+1) throw new InfrastructureError('INVALID_CONTRACT','Invalid graph input.');
  for (const name of names) {
   if (array && name === 'length') continue;
   if (!array) { structure(depth + 1); charge(name); }
   const d=Object.getOwnPropertyDescriptor(value,name);
   if (!d || !d.enumerable || !('value' in d)) throw new InfrastructureError('INVALID_CONTRACT','Invalid graph input.');
   visit(d.value,depth+1);
  }
  ancestors.delete(value);
 }
 visit(input,0);
}
