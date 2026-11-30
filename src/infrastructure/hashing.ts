import { createHash } from 'node:crypto';
import { readBytes, type Access } from './filesystem';
import type { ProjectRoot } from './paths';

export function hashBytes(bytes: Uint8Array): string { return `sha256:${createHash('sha256').update(bytes).digest('hex')}`; }
export async function hashFile(root: ProjectRoot, identity: string, access: Access): Promise<string> { return hashBytes(await readBytes(root, identity, access)); }
