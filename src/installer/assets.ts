import { InfrastructureError } from '../infrastructure/errors';
import { hashBytes } from '../infrastructure/hashing';
import { CATALOG, PACKAGE_DIRECTORY } from './catalog';
import { validateManifest } from './manifest';
import { decodeUtf8, InstallerObserver, ObservationBudget } from './observation';
import type { AssetDestination } from './types';

export interface PackageCatalog {
  readonly frameworkVersion: string | null;
  readonly assets: readonly (AssetDestination & {
    readonly hash: string | null;
    readonly issue: 'ASSET_UNAVAILABLE' | 'INSTALL_OBSERVATION_LIMIT' | null;
  })[];
}

/** Internal package-fixture seam. Production entry points always use the compiled layout. */
export async function inspectPackage(directory: string, budget: ObservationBudget,
  capture?: (path: string, bytes: Buffer) => void, retain?: (observer: InstallerObserver) => void): Promise<PackageCatalog> {
  const observer = new InstallerObserver({canonical: directory}, 'package', budget);
  let frameworkVersion: string | null = null;
  try {
    const {bytes} = await observer.observe('package.json', true);
    if (bytes) {
      const {version} = JSON.parse(decodeUtf8(bytes));
      frameworkVersion = validateManifest({schema_version: 1, framework_version: version, files: []}).framework_version;
    }
  } catch (error) {
    if (error instanceof InfrastructureError &&
        ['INSTALL_OBSERVATION_LIMIT', 'SCHEMA_ASSET_ERROR'].includes(error.code)) throw error;
  }
  const assets: PackageCatalog['assets'][number][] = [];
  for (const asset of CATALOG) {
    let hash: string | null = null;
    let issue: PackageCatalog['assets'][number]['issue'] = null;
    if (asset.source) {
      try {
        const {bytes} = await observer.observe(asset.source, true);
        if (!bytes || !decodeUtf8(bytes).trim()) issue = 'ASSET_UNAVAILABLE';
        else {
          hash = hashBytes(bytes);
          if (asset.group === 'core') capture?.(asset.path, bytes);
        }
      } catch (error) {
        issue = error instanceof InfrastructureError && error.code === 'INSTALL_OBSERVATION_LIMIT'
          ? error.code : 'ASSET_UNAVAILABLE';
      }
    }
    assets.push(Object.freeze({...asset, hash, issue}));
  }
  await observer.verify();
  retain?.(observer);
  return Object.freeze({frameworkVersion, assets: Object.freeze(assets)});
}

export function inspectInstallationAssets(): Promise<PackageCatalog> {
  return inspectPackage(PACKAGE_DIRECTORY, new ObservationBudget());
}
