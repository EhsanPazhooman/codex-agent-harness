import { AsyncLocalStorage } from 'node:async_hooks';
import { lstat, realpath } from 'node:fs/promises';
import type { ProjectContext } from '../contracts/snapshot';
import type { ProjectRoot } from '../infrastructure/paths';
import { InfrastructureError } from '../infrastructure/errors';
import { OperationBudget } from './budget';
import { candidateRecoveryPolicy, expandedCandidateRecoveryPolicy, isCandidatePolicy, type ResourceOperation } from './policy';

type Mode = 'bootstrap' | 'incremental' | 'index';
interface Binding {
  canonical: string;
  dev: bigint;
  ino: bigint;
  project: ProjectContext;
  mode: Mode;
}
interface Scope {
  budget: OperationBudget;
  binding?: Binding;
}
const scopes = new AsyncLocalStorage<Scope>();
const denied = (): never => {
  throw new InfrastructureError('INVALID_RESOURCE_POLICY', 'Candidate admission does not cover this operation and project.');
};

/** Entry point for the trusted host or explicit CLI operator. No project data selects this scope. */
export async function withCandidateTransaction<T>(root: ProjectRoot, project: ProjectContext, mode: Mode,
    operation: () => Promise<T>, contract: 'standard' | 'expanded-experiment' = 'standard'): Promise<T> {
  if (contract !== 'standard' && contract !== 'expanded-experiment') return denied();
  const canonical = root.canonical;
  const stat = await lstat(canonical, {bigint: true});
  if (!stat.isDirectory() || stat.isSymbolicLink() || await realpath(canonical) !== canonical) return denied();
  const binding = {canonical, dev: stat.dev, ino: stat.ino, project: {...project}, mode};
  const policy = contract === 'expanded-experiment' ? expandedCandidateRecoveryPolicy() : candidateRecoveryPolicy();
  return scopes.run({budget: new OperationBudget('transaction.io', policy), binding}, operation);
}

/** Resource access for v2 recovery or an explicit candidate read. Grants no transaction admission. */
export function withCandidateResources<T>(budget: OperationBudget, operation: () => T): T {
  if (!isCandidatePolicy(budget.policy)) return denied();
  return scopes.run({budget}, operation);
}

/** Use the pinned Legacy compatibility reader regardless of the caller's scope. */
export function withoutCandidateResources<T>(operation: () => T): T { return scopes.exit(operation); }

export function operationBudget(operation: ResourceOperation): OperationBudget {
  return scopes.getStore()?.budget.child(operation) ?? new OperationBudget(operation);
}

export function activeCandidateBudget(): OperationBudget | undefined { return scopes.getStore()?.budget; }
export function hasCandidateWriter(): boolean { return scopes.getStore()?.binding !== undefined; }

export function assertCandidateBinding(root: ProjectRoot, project: ProjectContext,
    identity: {dev: bigint; ino: bigint}, mode?: Mode): void {
  const binding = scopes.getStore()?.binding;
  if (!binding || (mode !== undefined && mode !== binding.mode) || root.canonical !== binding.canonical ||
      identity.dev !== binding.dev || identity.ino !== binding.ino ||
      project.project_id !== binding.project.project_id || project.branch !== binding.project.branch ||
      project.git_commit !== binding.project.git_commit) return denied();
}
