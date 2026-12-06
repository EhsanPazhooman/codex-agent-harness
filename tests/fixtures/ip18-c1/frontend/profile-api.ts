import type { Profile } from './types.ts';

export async function fetchProfile(id: string, read: (route: string) => Promise<Profile>) {
  return read('/profiles/' + encodeURIComponent(id));
}

export function profileLabel(profile: Profile) {
  return profile.name;
}
