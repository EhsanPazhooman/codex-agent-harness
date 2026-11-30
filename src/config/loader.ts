import { readYaml } from '../infrastructure/yaml';
import { InfrastructureError } from '../infrastructure/errors';
import type { ProjectRoot } from '../infrastructure/paths';
import { validateConfig } from './validation';
import type { HarnessConfig } from './types';

export async function loadConfig(root: ProjectRoot): Promise<HarnessConfig> {
  try { return validateConfig(await readYaml(root, 'harness.yaml', { kind: 'configuration' })); }
  catch (e) { if (e instanceof InfrastructureError && e.code === 'FILE_NOT_FOUND') throw new InfrastructureError('MISSING_CONFIG', 'harness.yaml was not found.'); throw e; }
}
