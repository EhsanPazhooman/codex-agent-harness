import { InfrastructureError } from '../infrastructure/errors';
import {
  assertEffectivePolicy, resourceRegistry, ResourceLimitError, resolveEffectivePolicy,
  type EffectivePolicy, type MutationState, type ResourceDiagnostic, type ResourceId, type ResourceOperation,
} from './policy';

type Usage = {used: number; peak: number};
type Accuracy = ResourceDiagnostic['accuracy'];
const invalidUsage = (): never => { throw new InfrastructureError('INVALID_LIMIT', 'Invalid resource accounting request.'); };
const remediation = 'Review the effective resource policy and supported capacity for this operation.';

/** Children change diagnostic scope and share the ledger for the lifetime of the operation. */
export class OperationBudget {
  #usage = new Map<ResourceId, Usage>();
  #state: {value: MutationState};
  constructor(readonly operation: ResourceOperation, readonly policy: EffectivePolicy = resolveEffectivePolicy(),
    mutationState: MutationState = 'none') {
    assertEffectivePolicy(policy);
    if (!['artifact.validate', 'artifact.parse', 'artifact.serialize', 'artifact.publish', 'knowledge.index',
      'knowledge.load', 'transaction.io', 'storage.experiment', 'analysis.structure', 'analysis.resolve', 'analysis.graph'].includes(operation) ||
      !['none', 'rolled_back', 'committed', 'recovery_required', 'unknown'].includes(mutationState)) invalidUsage();
    this.#state = {value: mutationState};
    Object.freeze(this);
  }

  child(operation: ResourceOperation): OperationBudget {
    return this.withPolicy(operation, this.policy);
  }

  withPolicy(operation: ResourceOperation, policy: EffectivePolicy): OperationBudget {
    const child = new OperationBudget(operation, policy, this.mutationState);
    child.#usage = this.#usage;
    child.#state = this.#state;
    return child;
  }

  get mutationState(): MutationState { return this.#state.value; }
  markMutation(state: MutationState): void { this.#state.value = state; }

  limit(id: ResourceId): number {
    if (!Object.hasOwn(resourceRegistry, id)) return invalidUsage();
    return this.policy.limits[id];
  }

  check(id: ResourceId, observed: number, accuracy: Accuracy, code: string, message: string): void {
    if (resourceRegistry[id]?.enforcement !== 'artifact' || !Number.isSafeInteger(observed) || observed < 0) return invalidUsage();
    if (observed > this.limit(id)) this.#refuse(id, observed, accuracy, code, message);
  }

  /** A fixed endpoint/protocol ceiling inside a cumulative operation allowance. */
  checkCeiling(id: ResourceId, limit: number, observed: number, accuracy: Accuracy, code: string, message: string): void {
    if (!Number.isSafeInteger(limit) || limit < 0 || limit > this.limit(id) || !Number.isSafeInteger(observed) || observed < 0) {
      return invalidUsage();
    }
    if (observed > limit) this.#refuse(id, observed, accuracy, code, message, limit);
  }

  charge(id: ResourceId, amount: number, code: string, message: string): void {
    if (resourceRegistry[id]?.enforcement !== 'cumulative') return invalidUsage();
    this.#admit(id, amount, code, message);
  }

  requireHeadroom(id: ResourceId, amount: number, code: string, message: string): void {
    if (resourceRegistry[id]?.enforcement !== 'cumulative' || !Number.isSafeInteger(amount) || amount < 0) return invalidUsage();
    const observed = (this.#usage.get(id)?.used ?? 0) + amount;
    if (observed > this.limit(id)) this.#refuse(id, Math.min(Number.MAX_SAFE_INTEGER, observed),
      Number.isSafeInteger(observed) ? 'exact' : 'lower_bound', code, message);
  }

  reserve(id: ResourceId, amount: number, code: string, message: string): () => void {
    if (resourceRegistry[id]?.enforcement !== 'retained') return invalidUsage();
    const usage = this.#admit(id, amount, code, message);
    let active = true;
    return () => {
      if (active) {
        usage.used -= amount;
        active = false;
      }
    };
  }

  usage(id: ResourceId): Readonly<Usage> {
    this.limit(id);
    return Object.freeze({...this.#usage.get(id) ?? {used: 0, peak: 0}});
  }

  #admit(id: ResourceId, amount: number, code: string, message: string): Usage {
    if (!Number.isSafeInteger(amount) || amount < 0) return invalidUsage();
    const usage = this.#usage.get(id) ?? {used: 0, peak: 0};
    if (amount > this.limit(id) - usage.used) {
      const exact = amount <= Number.MAX_SAFE_INTEGER - usage.used;
      this.#refuse(id, exact ? usage.used + amount : Number.MAX_SAFE_INTEGER, exact ? 'exact' : 'lower_bound', code, message);
    }
    usage.used += amount;
    usage.peak = Math.max(usage.peak, usage.used);
    this.#usage.set(id, usage);
    return usage;
  }

  #refuse(id: ResourceId, observed: number, accuracy: Accuracy, code: string, message: string, limit = this.limit(id)): never {
    const {unit, subsystem} = resourceRegistry[id];
    throw new ResourceLimitError(code, message, Object.freeze({id, subsystem, operation: this.operation,
      limit, observed, unit, accuracy, remediation, policyIdentity: this.policy.identity,
      mutationState: this.mutationState}));
  }
}
