import { InfrastructureError } from '../infrastructure/errors';

export const profileFlags = ['--resource-profile', '--candidate', '--expanded-candidate'] as const;
export type SelectedCandidate = true | 'expanded';

/** Old and public spellings enter the same trusted parser and policy paths. */
export function selectCandidate(flags: ReadonlyMap<string, string>): SelectedCandidate | undefined {
  if (profileFlags.filter(flag => flags.has(flag)).length > 1) {
    throw new InfrastructureError('RESOURCE_PROFILE_CONFLICT', 'Select one resource profile.');
  }
  const profile = flags.get('--resource-profile');
  if (profile === 'standard' || flags.has('--candidate')) return true;
  if (profile === 'large' || flags.has('--expanded-candidate')) return 'expanded';
  if (profile === undefined || profile === 'legacy') return undefined;
  throw new InfrastructureError('INVALID_RESOURCE_PROFILE', 'Unknown resource profile.');
}
