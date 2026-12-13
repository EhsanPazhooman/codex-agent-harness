import { parseYaml, serializeYaml, type ArtifactCodec } from '../infrastructure/yaml';
import { OperationBudget } from '../resources/budget';
import { candidateJournalBytes, candidateRecoveryPolicy, isCandidatePolicy, recoveryContract } from '../resources/policy';
import { InfrastructureError } from '../infrastructure/errors';
import { guardPrototypes, invalid, limit } from './intake';

const createdHarnessComment = Buffer.from('# bootstrap-created-harness\n');
const versionMarker = Buffer.from('# ip20-recovery-v2\n');

export function journalCodec(budget?: OperationBudget): ArtifactCodec {
  const policy = budget && isCandidatePolicy(budget.policy) ? budget.policy : candidateRecoveryPolicy();
  return {artifact: 'recovery_metadata', budget: budget?.withPolicy('artifact.parse', policy) ??
    new OperationBudget('artifact.parse', candidateRecoveryPolicy())};
}

export function recordsHarnessCreation(bytes: Buffer): boolean {
  return bytes.subarray(0, createdHarnessComment.length).equals(createdHarnessComment);
}

export function encodeRecoveryJournal(value: unknown, version: 1 | 2, createdHarness = false, budget?: OperationBudget): Buffer {
  const yaml = Buffer.from(serializeYaml(value, version === 2 ? journalCodec(budget) : undefined));
  const header = createdHarness ? [createdHarnessComment] : [];
  if (version === 2) header.push(versionMarker);
  const size = header.reduce((total, part) => total + part.length, yaml.length);
  if (size > candidateJournalBytes) return limit('Serialized recovery journal bytes.');
  return header.length ? Buffer.concat([...header, yaml], size) : yaml;
}

export function decodeRecoveryJournal(bytes: Buffer, budget: OperationBudget, bootstrap = false) {
  guardPrototypes();
  if (bytes.length > candidateJournalBytes) return limit('Recovery journal bytes.');
  const createdHarness = bootstrap && recordsHarnessCreation(bytes);
  const offset = createdHarness ? createdHarnessComment.length : 0;
  const v2 = bytes.subarray(offset, offset + versionMarker.length).equals(versionMarker);
  const version = v2 ? 2 : 1;
  const text = new TextDecoder('utf-8', {fatal: true, ignoreBOM: true}).decode(bytes.subarray(v2 ? offset + versionMarker.length : 0));
  const routing = budget.withPolicy('artifact.parse', candidateRecoveryPolicy());
  const value = parseYaml(text, v2 ? journalCodec(routing) : {artifact: 'transaction_metadata', budget: new OperationBudget('artifact.parse')});
  if (!value || typeof value !== 'object' || Array.isArray(value)) return invalid();
  if (value.schema_version !== version) {
    throw new InfrastructureError('UNSUPPORTED_SCHEMA_VERSION', 'Unsupported or ambiguous recovery journal version.');
  }
  if (!v2) return {version, value, policy:undefined} as const;
  const plan = bootstrap ? value : value.plan;
  const policy = plan && typeof plan === 'object' && !Array.isArray(plan) && plan.schema_version === 2
    ? recoveryContract(plan.policy_identity) : undefined;
  if (!policy) return invalid();
  if (!encodeRecoveryJournal(value, 2, createdHarness, budget.withPolicy('artifact.parse', policy)).equals(bytes)) return invalid();
  return {version, value, policy} as const;
}
