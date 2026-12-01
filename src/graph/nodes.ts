import { createKnowledgeIndexWithPreflight, type LocatedRecord, type KnowledgeIndex } from '../knowledge/index';
import { validateSourceInventoryForPersistence } from '../source/state-validation';
import { makeIdentity, parseIdentity } from '../contracts/identities';
import type { SourceInventory } from '../contracts/source';
import type { GraphNode } from '../contracts/models';
import { InfrastructureError } from '../infrastructure/errors';
import { preflightStructure } from './preflight';
import { NodeBudget } from './node-budget';
import { canonicalJson, serializeYaml } from '../infrastructure/yaml';

export interface NodeObservation { id: string; kind: 'symbol' | 'test'; source_hash: string }
export interface NodeIndex {
  get(id: string): GraphNode | undefined;
  all(): GraphNode[];
  sourceAvailability(id: string): 'available' | 'unavailable' | 'unknown';
}
const trusted = new WeakSet<object>();
const inventories = new WeakMap<object, SourceInventory>();
const knowledgeIndexes = new WeakMap<object, KnowledgeIndex>();
/** Internal owned Knowledge index; its methods return detached records. */
export function ownedKnowledge(index: unknown): KnowledgeIndex | undefined { return typeof index === 'object' && index !== null ? knowledgeIndexes.get(index) : undefined; }
/** Internal detached snapshot; only genuine constructed indexes have one. */
export function ownedInventory(index: unknown): SourceInventory | undefined { if(typeof index !== 'object' || index === null) return undefined; const inventory=inventories.get(index); return inventory && structuredClone(inventory); }
export function isOwnedNodeIndex(index: unknown): index is NodeIndex { return typeof index === 'object' && index !== null && trusted.has(index); }
function invalid(): never { throw new InfrastructureError('INVALID_CONTRACT', 'Graph node input is invalid.'); }
function limit(): never { throw new InfrastructureError('GRAPH_LIMIT', 'Graph node input exceeds its resource limit.'); }
const cmp = (a: string,b: string): number => a < b ? -1 : a > b ? 1 : 0;
/** Builds owned node identities from validated records, inventory, and explicit observations. */
export function buildNodeIndex(records: readonly LocatedRecord[], inventory: unknown, observations: readonly NodeObservation[] = []): NodeIndex {
  if (!Array.isArray(observations) || Object.getPrototypeOf(observations) !== Array.prototype) return invalid();
  if (observations.length > 1000) return limit();
  // The shared serializer applies early logical byte, depth, and node limits.
  try { preflightStructure(observations); serializeYaml(observations); } catch (e) {
    if (e instanceof InfrastructureError && (e.code === 'YAML_LIMIT' || e.code === 'GRAPH_LIMIT')) return limit();
    return invalid();
  }
  // Inventory validation normally clones before checking bytes; bound it first.
  try { preflightStructure(inventory); serializeYaml(inventory); } catch (e) {
    if (e instanceof InfrastructureError && (e.code === 'YAML_LIMIT' || e.code === 'GRAPH_LIMIT')) return limit();
    return invalid();
  }
  // The index validates wrappers and charges aggregate serialized bytes incrementally.
  const knowledge = createKnowledgeIndexWithPreflight(records, record => {
    try { preflightStructure(record, 1024 * 1024); }
    catch (e) {
      if (e instanceof InfrastructureError && e.code === 'YAML_LIMIT') throw new InfrastructureError('NOT_PERSISTABLE', 'Data exceeds persistent YAML limits or cannot be serialized.');
      throw e;
    }
  });
  const current = validateSourceInventoryForPersistence(inventory);
  const data = canonicalJson(observations);
  if (!Array.isArray(data)) return invalid();
  if (data.length > 1000) return limit();
  const nodes = new Map<string, GraphNode>();
  const files = new Map<string, { status: string; hash?: string }>();
  const budget = new NodeBudget();
  function add(node: GraphNode): void {
    budget.charge(node.id);
    if (nodes.has(node.id)) throw new InfrastructureError('DUPLICATE_NODE', 'Duplicate graph node identity.');
    nodes.set(node.id, node);
  }
  for (const entry of knowledge.all()) add({id: entry.record.id, kind: entry.record.type});
  for (const file of current.files) {
    const id = makeIdentity('source_file', file.path);
    files.set(id, {status:file.read_status, hash:file.hash});
    if (file.read_status === 'hashed') add({id, kind:'source_file'});
  }
  for (const value of data) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return invalid();
    const keys = Object.keys(value);
    if (keys.some(k => k !== 'id' && k !== 'kind' && k !== 'source_hash') || typeof value.id !== 'string' || (value.kind !== 'symbol' && value.kind !== 'test') || (typeof value.source_hash !== 'string' || !/^sha256:[a-f0-9]{64}$/.test(value.source_hash))) return invalid();
    let parsed; try { parsed = parseIdentity(value.id); } catch { return invalid(); }
    if (parsed.kind !== value.kind || parsed.path === undefined) return invalid();
    const file = files.get(makeIdentity('source_file', parsed.path));
    if (!file || file.status !== 'hashed' || value.source_hash !== file.hash) return invalid();
    add({id:value.id,kind:value.kind});
  }
  const ordered = [...nodes.values()].sort((a,b) => cmp(a.id,b.id));
  const api: NodeIndex = Object.freeze({
    get(id: string) { if (typeof id !== 'string') return invalid(); try { parseIdentity(id); } catch { return invalid(); } const n=nodes.get(id); return n && {...n}; },
    all() { return ordered.map(n => ({...n})); },
    sourceAvailability(id: string) { if (typeof id !== 'string') return invalid(); try { if (parseIdentity(id).kind !== 'source_file') return invalid(); } catch { return invalid(); } const f=files.get(id); return !f ? 'unknown' : f.status === 'hashed' ? 'available' : 'unavailable'; }
  });
  trusted.add(api);
  inventories.set(api,current);
  knowledgeIndexes.set(api,knowledge);
  return api;
}
