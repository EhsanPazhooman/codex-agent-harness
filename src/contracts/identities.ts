import { normalizeRelative } from '../infrastructure/paths';
import { PREFIXES, type RecordType, type NodeKind } from './models';
import { InfrastructureError } from '../infrastructure/errors';
export function isKnowledgeId(id: string, type?: RecordType): boolean {
 return typeof id === 'string' && (type === undefined || (typeof type === 'string' && Object.hasOwn(PREFIXES, type))) && (Object.keys(PREFIXES) as RecordType[]).some(t => (type === undefined || type === t) && id.startsWith(PREFIXES[t]) && /^[A-Z0-9-]+$/.test(id.slice(PREFIXES[t].length)));
}
export interface ParsedIdentity { kind: NodeKind; path?: string; detail?: string; id: string }
function bad(): never { throw new InfrastructureError('INVALID_IDENTITY', 'Invalid node identity.'); }
export function isWellFormedText(value: string): boolean { return !/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u.test(value); }
// Percent encoding is canonical UTF-8, with a single literal # separating path and detail.
export function makeIdentity(kind: 'source_file' | 'symbol' | 'test', path: string, detail?: string): string {
 if (!['source_file', 'symbol', 'test'].includes(kind) || typeof path !== 'string' || !isWellFormedText(path) || (detail !== undefined && (typeof detail !== 'string' || !isWellFormedText(detail)))) return bad();
 try { normalizeRelative(path); } catch { return bad(); }
 if (kind === 'source_file') { if (detail !== undefined) return bad(); return `FILE:${path}`; }
 if (kind === 'symbol' && !detail) return bad();
 if (detail !== undefined && (!detail || /[\x00-\x1f\x7f]/.test(detail))) return bad();
 let encoded: string;
 try { encoded = detail === undefined ? '' : `#${encodeURIComponent(detail)}`; } catch { return bad(); }
 // # and % in paths are encoded to prevent delimiter ambiguity.
 return `${kind === 'symbol' ? 'SYM' : 'TEST'}:${path.replace(/%/g, '%25').replace(/#/g, '%23')}${encoded}`;
}
export function parseIdentity(id: string): ParsedIdentity {
 if (typeof id !== 'string' || !isWellFormedText(id)) return bad();
 for (const type of Object.keys(PREFIXES) as RecordType[]) if (isKnowledgeId(id, type)) return { kind: type, id };
 if (id.startsWith('FILE:')) { const path = id.slice(5); try { normalizeRelative(path); } catch { return bad(); } return {kind:'source_file',path,id}; }
 const match = /^(SYM|TEST):([^#]+)(?:#(.+))?$/.exec(id); if (!match) return bad();
 try {
  const path = match[2].replace(/%23/g, '#').replace(/%25/g, '%');
  const detail = match[3] === undefined ? undefined : decodeURIComponent(match[3]);
  const kind = match[1] === 'SYM' ? 'symbol' : 'test';
  if (makeIdentity(kind, path, detail) !== id) return bad();
  return {kind,path,detail,id};
 } catch { return bad(); }
}
