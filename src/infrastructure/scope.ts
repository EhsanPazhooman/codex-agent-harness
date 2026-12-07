import { posix } from 'node:path';
import { normalizeRelative, validPortableComponent } from './paths';
import { InfrastructureError } from './errors';

export const DEVELOPMENT_CATEGORIES = ['node_modules', 'bin', 'obj', 'dist', 'cache'] as const;
export type DevelopmentCategory = typeof DEVELOPMENT_CATEGORIES[number];
export interface SourceScope { include: string[]; exclude: string[]; development_exclusions?: DevelopmentCategory[] }
export interface ScopeDecision { allowed: boolean; reason?: string }
const mandatoryDirs = new Set(['.git', '.harness', 'project-knowledge', '.ssh', '.aws', '.azure', '.gnupg', 'credentials', '.credentials', 'secrets', '.secrets']);
const developmentDirs: Record<DevelopmentCategory, string[]> = { node_modules: ['node_modules'], bin: ['bin'], obj: ['obj'], dist: ['dist'], cache: ['.cache', '.npm', '.yarn', '__pycache__'] };
const secret = /^(?:\.npmrc|\.netrc|\.pypirc|\.env.*|id_(?:rsa|dsa|ecdsa|ed25519)(?:\.pub)?|.*\.(?:pem|key|p12|pfx)|credentials(?:\..*)?)$/i;

/** Portable subset: literal components, *, ?, and ** as a complete component. */
export function validateGlob(pattern: string): void {
  if (!pattern || pattern.length > 256 || /[\\:\0\[\]{}()!]/.test(pattern) || pattern.startsWith('/') || pattern.endsWith('/')) throw new InfrastructureError('INVALID_GLOB', 'Invalid source glob.');
  for (const part of pattern.split('/')) {
    if (!validPortableComponent(part, true) || (part.includes('**') && part !== '**')) throw new InfrastructureError('INVALID_GLOB', 'Invalid source glob.');
  }
}

export function sourceDecision(identity: string, scope: SourceScope): ScopeDecision {
  const p = normalizeRelative(identity);
  for (const pattern of [...scope.include, ...scope.exclude]) validateGlob(pattern);
  const parts = p.split('/');
  if (parts.some(x => mandatoryDirs.has(x.toLowerCase()) || secret.test(x))) return { allowed: false, reason: 'mandatory security exclusion' };
  const categories = scope.development_exclusions ?? DEVELOPMENT_CATEGORIES;
  if (categories.some(c => !DEVELOPMENT_CATEGORIES.includes(c))) throw new InfrastructureError('INVALID_CONFIG', 'Unknown development exclusion.');
  if (parts.some(x => categories.some(c => developmentDirs[c].includes(x.toLowerCase())))) return { allowed: false, reason: 'development exclusion' };
  if (scope.exclude.some(g => posix.matchesGlob(p, g))) return { allowed: false, reason: 'configured exclusion' };
  if (!scope.include.some(g => posix.matchesGlob(p, g))) return { allowed: false, reason: 'not included' };
  return { allowed: true };
}

/** Binary suffixes and signatures are classified independently of text decoding. */
export function isKnownBinary(bytes: Uint8Array, identity = ''): boolean {
  if (/\.(?:pdf|png|jpe?g|gif|webp|ico|zip|gz|7z|rar|exe|dll|so|dylib|woff2?|ttf|otf)$/i.test(identity)) return true;
  const head = Buffer.from(bytes.subarray(0, 12));
  if (head.subarray(0, 5).equals(Buffer.from('%PDF-')) || head.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04])) || head.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return true;
  return false;
}
/** NUL and invalid UTF-8 are treated conservatively as binary. */
export function isBinary(bytes: Uint8Array, identity = ''): boolean {
  if (isKnownBinary(bytes, identity)) return true;
  if (bytes.includes(0)) return true;
  try { new TextDecoder('utf-8', { fatal: true }).decode(bytes); return false; } catch { return true; }
}
