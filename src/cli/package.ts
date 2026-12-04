import { readFileSync } from 'node:fs';
import { join } from 'node:path';

function metadata(): { version?: unknown; engines?: { node?: unknown } } {
  return JSON.parse(readFileSync(join(__dirname, '..', '..', 'package.json'), 'utf8'));
}

export function packageVersion(): string {
  const { version } = metadata();
  if (typeof version !== 'string' || version.length > 128 ||
      !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(version)) {
    throw new Error('Invalid package version');
  }
  return version;
}

export function supportedRuntime(): boolean {
  // This release declares a single supported major. Revisit this check when engines changes.
  if (metadata().engines?.node !== '>=24 <25') throw new Error('Unexpected package engines');
  return /^24\.\d+\.\d+$/.test(process.versions.node);
}
