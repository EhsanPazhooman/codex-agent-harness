import { InfrastructureError } from '../infrastructure/errors';

/** Internal logical identity budget. Caller validates identity and uniqueness separately. */
export class NodeBudget {
 private count = 0;
 private bytes = 0;
 charge(id: string): void {
  const bytes = Buffer.byteLength(id, 'utf8');
  if (this.count >= 10000 || bytes > 1048576 - this.bytes) {
   throw new InfrastructureError('GRAPH_LIMIT', 'Graph node input exceeds its resource limit.');
  }
  this.count++;
  this.bytes += bytes;
 }
}
