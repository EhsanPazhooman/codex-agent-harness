import { types } from 'node:util';
import { isWellFormedText } from '../contracts/identities';
import { InfrastructureError } from '../infrastructure/errors';
import { hashBytes } from '../infrastructure/hashing';
import { normalizeRelative } from '../infrastructure/paths';
import { parseYaml, serializeYaml, YAML_MAX_BYTES } from '../infrastructure/yaml';
import { OperationBudget } from '../resources/budget';
import { capture } from '../sync/intake';
import { guardUpgradeMarker } from '../sync/observation';
import { schemaRegistry } from '../validation/registry';
import { CATALOG, MANIFEST_PATH, pathOrder } from './catalog';
import { decodeUtf8, InstallerObserver, ObservationBudget, resolveInstallerRoot } from './observation';
import type { Manifest } from './types';

function invalid(): never {
  throw new InfrastructureError('INVALID_MANIFEST', 'Manifest does not satisfy the installation ownership contract.');
}

export function validateManifest(input: unknown): Manifest {
  let data;
  try { data = capture(input); } catch (error) {
    if (error instanceof InfrastructureError && error.code === 'SYNC_LIMIT') {
      throw new InfrastructureError('YAML_LIMIT', 'Manifest exceeds the structured data limit.');
    }
    return invalid();
  }
  if (data && typeof data === 'object' && !Array.isArray(data) && 'schema_version' in data &&
      typeof data.schema_version === 'number' && Number.isInteger(data.schema_version) && data.schema_version !== 1) {
    throw new InfrastructureError('UNSUPPORTED_SCHEMA_VERSION', 'Manifest schema version is unsupported.');
  }
  if (!data || typeof data !== 'object' || !('framework_version' in data) ||
      typeof data.framework_version !== 'string' || data.framework_version.length > 128 ||
      !schemaRegistry().validateSchemaOnly('manifest', data)) return invalid();
  const {framework_version, files} = data as unknown as Manifest;
  const seen = new Set<string>();
  const sorted = files.map(entry => {
    const {path, owner, installed_hash} = entry;
    try { if (normalizeRelative(path) !== path) return invalid(); } catch { return invalid(); }
    const folded = path.toLowerCase();
    if (seen.has(folded) || CATALOG.find(asset => asset.path === path)?.owner !== owner) return invalid();
    seen.add(folded);
    return Object.freeze({path, owner, installed_hash});
  }).sort((a, b) => pathOrder(a.path, b.path));
  return Object.freeze({schema_version: 1, framework_version, files: Object.freeze(sorted)});
}

export function parseManifest(input: string | Uint8Array): Manifest {
  const byteLength = typeof input === 'string' ? Buffer.byteLength(input) :
    types.isUint8Array(input) ? typedArrayByteLength.call(input) : invalid();
  if (byteLength > YAML_MAX_BYTES) {
    throw new InfrastructureError('YAML_LIMIT', 'Manifest exceeds the YAML byte limit.');
  }
  if (typeof input === 'string' && !isWellFormedText(input)) return invalid();
  let data;
  try { data = parseYaml(typeof input === 'string' ? input : decodeUtf8(input),
    {artifact:'installation_metadata', budget:new OperationBudget('artifact.parse')}); }
  catch (error) {
    if (error instanceof InfrastructureError && error.code === 'YAML_LIMIT') throw error;
    return invalid();
  }
  return validateManifest(data);
}

const typedArrayByteLength = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(Uint8Array.prototype), 'byteLength')!.get!;

export function serializeManifest(input: unknown): string {
  const manifest = validateManifest(input);
  const output = serializeYaml(manifest,{artifact:'installation_metadata', budget:new OperationBudget('artifact.serialize')});
  if (JSON.stringify(parseManifest(output)) !== JSON.stringify(manifest)) return invalid();
  return output;
}

/** Reads the exact fixed destination in a selected, canonical project directory. */
export async function readManifest(root: string): Promise<{readonly manifest: Manifest; readonly hash: string} | null> {
  const selected = await resolveInstallerRoot(root);
  const guard = guardUpgradeMarker(selected);
  const observer = new InstallerObserver(selected, 'target', new ObservationBudget());
  await guard();
  try {
    const {bytes} = await observer.observe(MANIFEST_PATH, true);
    const result = bytes ? Object.freeze({manifest: parseManifest(bytes), hash: hashBytes(bytes)}) : null;
    await observer.verify();
    return result;
  } finally { await guard(); }
}
