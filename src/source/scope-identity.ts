import { DEVELOPMENT_CATEGORIES, validateGlob, type SourceScope, type DevelopmentCategory } from '../infrastructure/scope';
import { InfrastructureError } from '../infrastructure/errors';
import { canonicalJson } from '../infrastructure/yaml';
import { hashBytes } from '../infrastructure/hashing';
import { isWellFormedText } from '../contracts/identities';

export interface EffectiveSourceScope { include: string[]; exclude: string[]; development_exclusions: DevelopmentCategory[] }
/** Order and duplicates do not affect the existing any-match selection policy. */
export function canonicalSourceScope(scope: SourceScope): EffectiveSourceScope {
 try {
  if (!scope || typeof scope !== 'object' || Array.isArray(scope) || ![Object.prototype, null].includes(Object.getPrototypeOf(scope))) throw new InfrastructureError('INVALID_CONFIG', 'Invalid source scope.');
  const field = (name: string, required: boolean): unknown => {
    const descriptor = Object.getOwnPropertyDescriptor(scope, name);
    if (!descriptor) { if (required) throw new InfrastructureError('INVALID_CONFIG', 'Invalid source scope.'); return undefined; }
    if (!descriptor.enumerable || !('value' in descriptor)) throw new InfrastructureError('INVALID_CONFIG', 'Invalid source scope.');
    return descriptor.value;
  };
  const include = field('include', true); const exclude = field('exclude', true); const dev = field('development_exclusions', false);
  if (Object.hasOwn(scope, 'development_exclusions') && dev === undefined) throw new InfrastructureError('INVALID_CONFIG', 'Invalid source scope.');
  let copied: SourceScope;
  try { copied = canonicalJson(dev === undefined ? { include, exclude } : { include, exclude, development_exclusions: dev }) as unknown as SourceScope; }
  catch { throw new InfrastructureError('INVALID_CONFIG', 'Invalid source scope.'); }
  if (!Array.isArray(copied.include) || !Array.isArray(copied.exclude) || (copied.development_exclusions !== undefined && !Array.isArray(copied.development_exclusions))) throw new InfrastructureError('INVALID_CONFIG', 'Invalid source scope.');
  const patterns = (items: string[]): string[] => {
    for (const item of items) { if (typeof item !== 'string' || !isWellFormedText(item)) throw new InfrastructureError('INVALID_CONFIG', 'Invalid source scope.'); validateGlob(item); }
    return [...new Set(items)].sort();
  };
  const categories = copied.development_exclusions ?? DEVELOPMENT_CATEGORIES;
  if (categories.some(c => !DEVELOPMENT_CATEGORIES.includes(c))) throw new InfrastructureError('INVALID_CONFIG', 'Invalid source scope.');
  return { include: patterns(copied.include), exclude: patterns(copied.exclude), development_exclusions: [...new Set(categories)].sort() };
 } catch (error) {
  if (error instanceof InfrastructureError) throw error;
  throw new InfrastructureError('INVALID_CONFIG', 'Invalid source scope.');
 }
}
export function sourceScopeFingerprint(scope: SourceScope): string {
  return hashBytes(Buffer.from(JSON.stringify(canonicalJson({ policy_version: 1, ...canonicalSourceScope(scope) })), 'utf8'));
}
