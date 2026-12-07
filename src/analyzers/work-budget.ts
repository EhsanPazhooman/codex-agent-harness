import { resourceRegistry, type ResourceId } from '../resources/policy';
import type { OperationBudget } from '../resources/budget';
import { InfrastructureError } from '../infrastructure/errors';

const message = 'Analyzer resource limit exceeded.';
export function chargeAnalysis(resource: ResourceId, current: number, amount: number, operation?: OperationBudget): number {
 if (operation?.policy.laboratory) operation.charge(resource, amount, 'ANALYZER_LIMIT', message);
 else if (!Number.isSafeInteger(current) || !Number.isSafeInteger(amount) || current < 0 ||
          amount < 0 || amount > resourceRegistry[resource].legacy - current) {
  throw new InfrastructureError('ANALYZER_LIMIT', message);
 }
 return current + amount;
}

export function chargeLogical(current: number, bytes: number, operation?: OperationBudget): number {
 return chargeAnalysis('analysis.resolver_bytes', current, bytes, operation);
}

export function admitImportEdge(current: number, operation?: OperationBudget): number {
 return chargeAnalysis('analysis.import_edges', current, 1, operation);
}
