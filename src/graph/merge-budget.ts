import { OperationBudget } from '../resources/budget';
import type { ResourceId } from '../resources/policy';

export class MergeBudget {
 constructor(private readonly operation = new OperationBudget('analysis.graph')) {}
 private charge(id: ResourceId, amount: number): void {
  this.operation.charge(id, amount, 'GRAPH_LIMIT', 'Combined graph exceeds its resource limit.');
 }
 edge(): void { this.charge('graph.merged_edges', 1); }
 identity(bytes: number): void { this.charge('graph.edge_identity_bytes', bytes); }
 evidence(): void { this.charge('graph.evidence_occurrences', 1); }
 key(bytes: number): void { this.charge('graph.evidence_key_bytes', bytes); }
}
