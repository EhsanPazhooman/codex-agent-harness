import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import Ajv2020 from 'ajv/dist/2020';
import { InfrastructureError } from '../infrastructure/errors';
import { parseYaml, canonicalJson } from '../infrastructure/yaml';
import { OperationBudget } from '../resources/budget';
import { validateGlob, DEVELOPMENT_CATEGORIES } from '../infrastructure/scope';
import type { HarnessConfig, HarnessConfigInput } from './types';

// The schema is a shipped package asset, located relative to the compiled module.
const schema = parseYaml(readFileSync(join(__dirname, '..', '..', 'schemas', 'harness-config.schema.yaml'), 'utf8'),
  {artifact:'schema_asset', budget:new OperationBudget('artifact.parse')});
const validate = new Ajv2020({ strict: true, allErrors: true, coerceTypes: false, removeAdditional: false, useDefaults: false }).compile<HarnessConfigInput>(schema as object);

export function validateConfig(input: unknown): HarnessConfig {
  try { input = canonicalJson(input); } catch { throw new InfrastructureError('INVALID_CONFIG', 'Configuration must contain JSON-compatible data.'); }
  if (input && typeof input === 'object' && 'schema_version' in input && typeof input.schema_version === 'number' && input.schema_version !== 1)
    throw new InfrastructureError('UNSUPPORTED_SCHEMA_VERSION', 'Unsupported configuration schema version.');
  if (!validate(input)) throw new InfrastructureError('INVALID_CONFIG', `Configuration validation failed (${[...new Set(validate.errors?.map(e => e.keyword))].join(', ')}).`);
  try { for (const pattern of [...input.source.include, ...(input.source.exclude ?? [])]) validateGlob(pattern); }
  catch { throw new InfrastructureError('INVALID_CONFIG', 'Configuration contains an invalid source glob.'); }
  return { schema_version: 1, source: { include: [...input.source.include], exclude: [...(input.source.exclude ?? [])], development_exclusions: [...(input.source.development_exclusions ?? DEVELOPMENT_CATEGORIES)] }, context: { max_depth: input.context?.max_depth ?? 3, max_nodes: input.context?.max_nodes ?? 100, include_drafts: input.context?.include_drafts ?? false } };
}
