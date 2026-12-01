import type { DiscoveryIssue } from '../contracts/source';

const compare = (a: string, b: string): number => a < b ? -1 : a > b ? 1 : 0;
export function compareIssues(a: DiscoveryIssue, b: DiscoveryIssue): number {
  return compare(a.path ?? '', b.path ?? '') || compare(a.code, b.code);
}
