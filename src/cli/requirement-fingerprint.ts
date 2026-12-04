import { InfrastructureError } from '../infrastructure/errors';
import { failure, success } from './results';

export async function runRequirementFingerprint(args: string[]) {
  const command = args[0] === '--json' ? args.slice(1) : args;
  if (command[0] !== 'requirement' || command[1] !== 'fingerprint' ||
      !(command.length === 2 || (args === command && command.length === 3 && command[2] === '--json'))) {
    return failure('INVALID_ARGUMENTS');
  }

  const interrupts = new AbortController();
  const interrupt = () => interrupts.abort();
  process.on('SIGINT', interrupt);
  process.on('SIGTERM', interrupt);
  try {
    const { readProposal }: typeof import('./proposal-input') = require('./proposal-input');
    const { data } = await readProposal(process.stdin, interrupts.signal);
    if (interrupts.signal.aborted) throw new InfrastructureError('INTERRUPTED', 'Interrupted.');
    const { requirementFingerprint }: typeof import('../knowledge/lifecycle') = require('../knowledge/lifecycle');
    return success({ fingerprint: requirementFingerprint(data) });
  } catch (error) {
    const { readFailure }: typeof import('./read-errors') = require('./read-errors');
    return readFailure(error, 'requirement');
  } finally {
    process.off('SIGINT', interrupt);
    process.off('SIGTERM', interrupt);
  }
}
