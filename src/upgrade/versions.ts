import { InfrastructureError } from '../infrastructure/errors';
import { validateManifest } from '../installer/manifest';

export interface ReleaseVersion {
  readonly identity: string;
  readonly core: readonly [string, string, string];
  readonly prerelease: readonly string[];
  readonly build: readonly string[];
}

export function parseReleaseVersion(input: unknown): ReleaseVersion {
  if (typeof input !== 'string' || input.length > 128) return invalid();
  // Keep admission exactly aligned with the shipped manifest schema.
  try { validateManifest({schema_version: 1, framework_version: input, files: []}); }
  catch (error) {
    if (error instanceof InfrastructureError && error.code === 'INVALID_MANIFEST') return invalid();
    throw error;
  }
  const [unbuilt, built] = input.split('+');
  const dash = unbuilt.indexOf('-');
  const core = (dash < 0 ? unbuilt : unbuilt.slice(0, dash)).split('.') as [string, string, string];
  return Object.freeze({identity: input, core: Object.freeze(core),
    prerelease: Object.freeze(dash < 0 ? [] : unbuilt.slice(dash + 1).split('.')),
    build: Object.freeze(built === undefined ? [] : built.split('.'))});
}

function invalid(): never {
  throw new InfrastructureError('INVALID_RELEASE_VERSION', 'Expected a canonical manifest release version.');
}

type Order = -1 | 0 | 1;
const order = (a: string | number, b: string | number): Order => a < b ? -1 : a > b ? 1 : 0;
const numericOrder = (a: string, b: string): Order => order(a.length, b.length) || order(a, b);

function precedence(a: ReleaseVersion, b: ReleaseVersion): Order {
  for (const [index, item] of a.core.entries()) {
    const compared = numericOrder(item, b.core[index]);
    if (compared) return compared;
  }
  if (!a.prerelease.length || !b.prerelease.length) return order(b.prerelease.length, a.prerelease.length);
  for (let index = 0; index < Math.min(a.prerelease.length, b.prerelease.length); index++) {
    const left = a.prerelease[index];
    const right = b.prerelease[index];
    const leftNumeric = /^\d+$/.test(left);
    const rightNumeric = /^\d+$/.test(right);
    const compared = leftNumeric && rightNumeric ? numericOrder(left, right) :
      leftNumeric !== rightNumeric ? (leftNumeric ? -1 : 1) : order(left, right);
    if (compared) return compared;
  }
  return order(a.prerelease.length, b.prerelease.length);
}

export function compareReleaseVersions(left: unknown, right: unknown): {readonly precedence: Order; readonly exact: boolean} {
  const a = parseReleaseVersion(left);
  const b = parseReleaseVersion(right);
  return Object.freeze({precedence: precedence(a, b), exact: a.identity === b.identity});
}
