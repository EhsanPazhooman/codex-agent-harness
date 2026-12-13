import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import Ajv2020 from 'ajv/dist/2020';
import type { ValidateFunction } from 'ajv';
import { parseYaml, canonicalJson, type ArtifactCodec } from '../infrastructure/yaml';
import { InfrastructureError } from '../infrastructure/errors';
import { PREFIXES, type RecordType } from '../contracts/models';
import { OperationBudget } from '../resources/budget';
import { isCandidatePolicy } from '../resources/policy';

export const SCHEMA_IDS: Readonly<Record<RecordType, string>> = Object.freeze(Object.fromEntries(Object.keys(PREFIXES).map(t => [t, t.replace(/_/g, '-')])) as Record<RecordType, string>);
export const ASSETS = Object.freeze(['harness-config', 'evidence', ...Object.values(SCHEMA_IDS), 'graph-edge', 'graph', 'source-inventory', 'source-snapshot', 'coverage', 'sync-state', 'sync-lock', 'recovery-plan', 'incremental-recovery-plan', 'recovery-plan-v2', 'incremental-recovery-plan-v2', 'recovery-plan-v2-expanded', 'incremental-recovery-plan-v2-expanded', 'manifest', 'upgrade-recovery-plan', 'migration-recovery-plan'] as const);
const base = 'https://codexagentharness.local/schemas/';
/** Registry accepts only shipped assets at the fixed package location. */
export class SchemaRegistry {
 readonly #validators = new Map<string, ValidateFunction>();
 constructor(private readonly failFast = false) {
  const directory = join(__dirname, '..', '..', 'schemas');
  const ajv = new Ajv2020({strict:true, allErrors:!failFast, coerceTypes:false, removeAdditional:false, useDefaults:false});
  const seen = new Set<string>();
  const codec = {artifact: 'schema_asset', budget: new OperationBudget('artifact.parse')} as const;
  try {
   for (const name of ASSETS) {
    const schema = parseYaml(readFileSync(join(directory, `${name}.schema.yaml`), 'utf8'), codec);
    if (!schema || typeof schema !== 'object' || Array.isArray(schema) || typeof schema.$id !== 'string') throw new Error('id');
    if (seen.has(schema.$id)) throw new InfrastructureError('DUPLICATE_SCHEMA_ID', 'Duplicate schema identifier.');
    seen.add(schema.$id);
    if (schema.$id !== `${base}${name}.schema.yaml`) throw new Error('unexpected id');
    ajv.addSchema(schema);
   }
   for (const name of ASSETS) { const validate = ajv.getSchema(`${base}${name}.schema.yaml`); if (!validate) throw new Error('missing'); this.#validators.set(name, validate); }
  } catch (e) { if (e instanceof InfrastructureError && e.code === 'DUPLICATE_SCHEMA_ID') throw e; throw new InfrastructureError('SCHEMA_ASSET_ERROR', 'Unable to load or compile trusted schema assets.'); }
 }
 /** Shape only: does not enforce domain lexical or endpoint rules. */
 validateSchemaOnly(name: string, input: unknown, codec?: ArtifactCodec): boolean {
  if (codec?.budget.policy.scaled && !this.failFast) {
   return (laboratoryInstance ??= new SchemaRegistry(true)).validateSchemaOnly(name, input, codec);
  }
  const validate = this.#validators.get(name);
  if (!validate) throw new InfrastructureError('UNKNOWN_SCHEMA', 'Unknown schema identifier.');
  if (codec) return !!validate(canonicalJson(input, codec));
  try { return !!validate(canonicalJson(input)); } catch { return false; }
 }

 /** For an already detached, bounded value from the codec, which AJV only reads. */
 validateOwnedSchema(name: string, input: unknown, codec: ArtifactCodec): boolean {
  if (!isCandidatePolicy(codec.budget.policy)) return this.validateSchemaOnly(name, input, codec);
  if (!this.failFast) return (laboratoryInstance ??= new SchemaRegistry(true)).validateOwnedSchema(name, input, codec);
  const validate = this.#validators.get(name);
  if (!validate) throw new InfrastructureError('UNKNOWN_SCHEMA', 'Unknown schema identifier.');
  return !!validate(input);
 }
}
let instance: SchemaRegistry | undefined;
let laboratoryInstance: SchemaRegistry | undefined;
export function schemaRegistry(): SchemaRegistry { return instance ??= new SchemaRegistry(); }
