import type { Relation } from '../contracts/relations';
import type { traversalCursor } from './index';

export type Direction = 'forward' | 'reverse';
type Cursor = NonNullable<ReturnType<typeof traversalCursor>>;
export type TopologyEntry = NonNullable<ReturnType<Cursor['entry']>>;
type Node = { id: string; depth: number };
type Gate = 'depth' | 'nodes' | 'examined_edges' | 'returned_edges';
type Limits = { maxDepth: number; maxNodes: number; maxExaminedEdges: number; maxReturnedEdges: number };

interface TraversalHooks<N extends Node, T> {
  beforeCount?(id: string): boolean;
  beforeEntry?(id: string): boolean;
  eligible(edge: TopologyEntry, target: string, direction: Direction): T | 'skip' | 'stop';
  limited(reason: Gate): void;
  admit(current: N, edge: TopologyEntry, direction: Direction, target: string, eligible: T,
    known: boolean, duplicate: boolean): { added?: N } | undefined;
}

/** Internal topology only. The caller owns accounting and the retained event ledger. */
export function walkTopology<N extends Node, T>(
  cursor: Cursor, nodes: N[], directions: readonly Direction[], limits: Limits,
  counts: { examinedEdges: number }, hooks: TraversalHooks<N, T>,
): void {
  const seen = new Set([nodes[0].id]);
  const tuples = new Map<string, Map<Relation, Set<string>>>();
  let edges = 0;
  for (let q = 0; q < nodes.length; q++) {
    const current = nodes[q];
    for (const direction of directions) {
      if (hooks.beforeCount?.(current.id) === false) return;
      const count = cursor.count(current.id, direction);
      for (let i = 0; i < count; i++) {
        if (counts.examinedEdges >= limits.maxExaminedEdges) {
          hooks.limited('examined_edges');
          return;
        }
        if (hooks.beforeEntry?.(current.id) === false) return;
        const edge = cursor.entry(current.id, direction, i)!;
        counts.examinedEdges++;
        const target = direction === 'forward' ? edge.to : edge.from;
        const eligibility = hooks.eligible(edge, target, direction);
        if (eligibility === 'skip') continue;
        if (eligibility === 'stop') return;
        const known = seen.has(target);
        const duplicate = tuples.get(edge.from)?.get(edge.relation)?.has(edge.to) ?? false;
        if (!known && current.depth >= limits.maxDepth) {
          hooks.limited('depth');
          continue;
        }
        if (!known && nodes.length >= limits.maxNodes) {
          hooks.limited('nodes');
          return;
        }
        if (!duplicate && edges >= limits.maxReturnedEdges) {
          hooks.limited('returned_edges');
          return;
        }
        const event = hooks.admit(current, edge, direction, target, eligibility, known, duplicate);
        if (!event) return;
        if (event.added) {
          seen.add(target);
          nodes.push(event.added);
        }
        if (!duplicate) {
          let relations = tuples.get(edge.from);
          if (!relations) tuples.set(edge.from, relations = new Map());
          let targets = relations.get(edge.relation);
          if (!targets) relations.set(edge.relation, targets = new Set());
          targets.add(edge.to);
          edges++;
        }
      }
    }
  }
}
