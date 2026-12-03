import { isDeepStrictEqual } from 'node:util';
import { recheckBootstrapSource } from '../bootstrap';
import type { ProjectContext, SourceSnapshot } from '../contracts/snapshot';
import type { SourceInventory } from '../contracts/source';
import { InfrastructureError } from '../infrastructure/errors';
import { compareSourceSnapshot, type SourceComparison } from '../source/comparison';
import { verifyComparison } from './incremental-model';
import type { TransactionFiles } from './transaction-fs';

interface SourceObservation {
  baseline: SourceSnapshot;
  projectContext: ProjectContext;
  inventory: SourceInventory;
  configHash: string;
}

export interface IncrementalSourceProof extends SourceObservation {
  comparison: SourceComparison;
}

function changed(): never {
  throw new InfrastructureError('PREPARATION_CHANGED', 'Incremental source comparison changed or could not be verified.');
}

export async function observeIncrementalSource(fs: TransactionFiles, source: SourceObservation): Promise<IncrementalSourceProof> {
  const {baseline, projectContext, inventory} = source;
  await fs.guard();
  fs.budget.action();
  try {
    const comparison = await compareSourceSnapshot(fs.root, inventory.scope, projectContext, baseline);
    verifyComparison(comparison, baseline, inventory, projectContext);
    return {...source, comparison};
  } catch {
    return changed();
  } finally { await fs.guard(); }
}

export async function recheckIncrementalSource(fs: TransactionFiles, proof: IncrementalSourceProof): Promise<void> {
  await recheckBootstrapSource(fs.root, undefined, proof.configHash, proof.inventory, 0, () => fs.guard(), fs.budget);
  const current = await observeIncrementalSource(fs, proof);
  if (!isDeepStrictEqual(current.comparison, proof.comparison)) return changed();
}
