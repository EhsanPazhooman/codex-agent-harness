import { OperationBudget } from '../resources/budget';

/** Internal logical identity budget. Caller validates identity and uniqueness separately. */
export class NodeBudget {
 constructor(private readonly operation = new OperationBudget('analysis.graph')) {}
 charge(id: string): void {
  const message = 'Graph node input exceeds its resource limit.';
  this.operation.charge('graph.nodes', 1, 'GRAPH_LIMIT', message);
  this.operation.charge('graph.node_identity_bytes', Buffer.byteLength(id, 'utf8'), 'GRAPH_LIMIT', message);
 }
}
