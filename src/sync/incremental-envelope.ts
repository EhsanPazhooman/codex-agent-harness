import { isDeepStrictEqual } from 'node:util';
import { reason } from '../bootstrap/intake';
import type { ProjectContext } from '../contracts/snapshot';
import { InfrastructureError } from '../infrastructure/errors';
import { validateProjectContext } from '../source/snapshot';
import { schemaRegistry } from '../validation/registry';
import { UINT64_MAX, validateRecoveryPlan, type LocalIdentity, type RecoveryPlan } from './contracts';
import { capture, invalid, limit } from './intake';
import { IMAGE_LIMIT, compareText, yamlBytes, type SyncReviewMetadata } from './incremental-model';
import { BOOTSTRAP_DIRECTORIES, REQUIRED_OUTPUTS, SNAPSHOT } from './paths';
import { INDEX, decodeYaml } from './transaction-fs';

type PlanEntry = RecoveryPlan['entries'][number];
export type Image = NonNullable<PlanEntry['before']>;
export interface BoundImage { identity: LocalIdentity; image: Image }
export interface IncrementalEnvelope {
  schema_version: 1;
  kind: 'incremental_sync';
  plan: RecoveryPlan;
  scaffold: LocalIdentity[];
  originals: (LocalIdentity | null)[];
  historical: BoundImage | null;
  index: BoundImage | null;
  prior_context: ProjectContext;
  desired_status: 'pending' | 'synced';
  review: SyncReviewMetadata;
}
export type EffectiveEntry = PlanEntry & {original: LocalIdentity | null};

export function acceptanceOrder(a: string, b: string): number {
  return a === b ? 0 : a === SNAPSHOT ? 1 : b === SNAPSHOT ? -1 : compareText(a, b);
}

export function effectiveEntries(envelope: IncrementalEnvelope): EffectiveEntry[] {
  const entries = envelope.plan.entries.map((entry, index) => ({...entry, original: envelope.originals[index]}));
  if (envelope.index) entries.push({path: INDEX, before: envelope.index.image, after: null, original: envelope.index.identity});
  return entries.sort((a, b) => acceptanceOrder(a.path, b.path));
}

export function unchanged(entry: PlanEntry): boolean {
  return entry.before?.sha256 === entry.after?.sha256;
}

export function serializeEnvelope(envelope: IncrementalEnvelope): Buffer {
  try { return yamlBytes(envelope); }
  catch (error) {
    if (error instanceof InfrastructureError && error.code === 'YAML_LIMIT') return limit('Incremental envelope YAML bytes.');
    throw error;
  }
}

export function validateIncrementalRecoveryPlan(input: unknown): IncrementalEnvelope {
  const value = capture(input);
  if (!schemaRegistry().validateSchemaOnly('incremental-recovery-plan', value)) return invalid();
  const envelope = value as IncrementalEnvelope;
  envelope.plan = validateRecoveryPlan(envelope.plan);
  envelope.prior_context = validateProjectContext(envelope.prior_context);
  const {plan, scaffold, originals, historical, index, prior_context, review} = envelope;
  if (plan.mode !== 'sync' || plan.project_context.project_id !== prior_context.project_id ||
      originals.length !== plan.entries.length || scaffold.length !== BOOTSTRAP_DIRECTORIES.length ||
      originals.length + Number(!!index) > 2048) return invalid();
  for (const identity of [...scaffold, ...originals, historical?.identity, index?.identity]) {
    if (identity && (BigInt(identity.dev) !== BigInt(plan.root_identity.dev) || BigInt(identity.ino) <= 0n ||
        BigInt(identity.ino) > UINT64_MAX)) return invalid();
  }
  for (const directory of plan.directories) {
    const position = BOOTSTRAP_DIRECTORIES.indexOf(directory.path);
    if (position < 0 || !isDeepStrictEqual(directory.before_identity, scaffold[position])) return invalid();
  }
  let bytes = index?.image.size_bytes ?? 0;
  for (const [position, entry] of plan.entries.entries()) {
    if (Boolean(entry.before) !== Boolean(originals[position]) ||
        (REQUIRED_OUTPUTS.some(path => path === entry.path) && !entry.before)) return invalid();
    bytes += entry.before?.size_bytes ?? 0;
  }
  if (bytes > IMAGE_LIMIT) return limit('Original image bytes including the derived index.');
  const uniqueSorted = (keys: string[]) => keys.every((key, position) => position === 0 || key > keys[position - 1]);
  if (!uniqueSorted(review.reviews.map(item => item.path)) || !uniqueSorted(review.recordRemovals.map(item => item.path)) ||
      !uniqueSorted(review.requirementChanges.map(item => item.id))) return invalid();
  for (const row of review.reviews) reason(row.reason);
  for (const row of review.recordRemovals) reason(row.reason);
  for (const row of review.requirementChanges) for (const decision of row.decisions) reason(decision.reason);
  if (review.rereviewReason !== undefined) reason(review.rereviewReason);
  serializeEnvelope(envelope);
  return envelope;
}

export function checkedEnvelope(input: IncrementalEnvelope): {envelope: IncrementalEnvelope; bytes: Buffer} {
  const envelope = validateIncrementalRecoveryPlan(input);
  const bytes = serializeEnvelope(envelope);
  if (!isDeepStrictEqual(validateIncrementalRecoveryPlan(decodeYaml(bytes)), envelope)) return invalid();
  return {envelope, bytes};
}
