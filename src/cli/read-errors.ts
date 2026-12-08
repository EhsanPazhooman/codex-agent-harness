import type { CliResult } from '../types';
import { InfrastructureError } from '../infrastructure/errors';
import { ResourceLimitError } from '../resources/policy';
import { GateError } from './managed';
import { failedException } from './results';

const messages: Record<string,string> = {
  INVALID_RESOURCE_POLICY:'Candidate resource admission is invalid for this operation.',
  REPORT_FILE_UNAVAILABLE:'Provide a new complete-report file in a trusted directory outside the project.',
  INVALID_PROPOSAL:'Provide one valid UTF-8 JSON proposal without duplicate keys.',
  PROPOSAL_TTY:'Redirect or pipe a proposal into stdin for apply.',
  PROPOSAL_READ_FAILURE:'The proposal could not be read from stdin.',
  PROPOSAL_WIRE_LIMIT:'The proposal exceeds the 32 MiB stdin byte limit.',
  PROPOSAL_STRUCTURE_LIMIT:'The proposal exceeds the JSON depth or node limit.',
  APPROVAL_REQUIRED:'Explicit approval is required for this transaction.',
  APPROVAL_MISMATCH:'The reviewed fingerprint differs from the fresh observation. Review a new preview or inspection.',
  SYNCED_INELIGIBLE:'The candidate is ineligible for synced status.',
  RECOVERY_ACTION_UNAVAILABLE:'The selected action is unavailable for the observed recovery state.',
  INTERRUPTED:'Interrupted before transaction execution.',
  INDEX_TEMP_CONFLICT:'A derived-index temporary file already exists. Review it offline.',
  INDEX_WRITE_FAILURE:'Derived index publication or verification failed. Inspect the cache and recorded state.',
  RECOVERY_REQUIRED:'Core could not establish a consistent, readable project observation.',
  PREPARATION_CHANGED:'The project changed during observation.',
  INVALID_CONTRACT:'Project data or declared context failed contract validation.',
  INVALID_YAML:'Project data contains invalid YAML.',
  DUPLICATE_YAML_KEY:'Project YAML contains a duplicate key.',
  INVALID_UTF8:'Project data is not valid UTF-8.',
  FILE_READ_FAILURE:'Project data could not be read.',
  FILE_NOT_FOUND:'A required project file could not be located.',
  FILE_TOO_LARGE:'A project file exceeds the read limit.',
  YAML_LIMIT:'Project data exceeds the YAML limits.',
  BOOTSTRAP_REQUIRED:'A stored source snapshot is required.',
  INCOMPLETE_MODEL:'Required stored model data is missing.',
  PROJECT_CONTEXT_REQUIRED:'Supply --project-id for coverage without a stored snapshot.',
  CURRENT_GRAPH_INVALID:'Stored Knowledge and current source references disagree. Review the project before syncing.',
  NOT_PERSISTABLE:'Project data exceeds a persistence constraint.',
  DUPLICATE_KNOWLEDGE:'Knowledge identities or locations are duplicated.',
  DUPLICATE_NODE:'A graph node identity is duplicated.',
  INVALID_RELATION_ENDPOINTS:'The relation has invalid endpoint kinds.',
  DIRECTORY_CHANGED:'A directory changed during observation.',
  DIRECTORY_READ_FAILURE:'A directory could not be read.',
};
for (const code of ['KNOWLEDGE_LIMIT','GRAPH_LIMIT','ANALYZER_LIMIT','ANALYSIS_LIMIT','DATABASE_LIMIT','CONTEXT_LIMIT',
  'SYNC_LIMIT','BOOTSTRAP_LIMIT','DIRECTORY_LIMIT','EVIDENCE_LIMIT']) messages[code] = 'The operation exceeds its resource limit.';

const requirementMessages: Readonly<Record<string, string>> = {
  PROPOSAL_TTY: 'Redirect or pipe a Requirement JSON record into stdin.',
  INTERRUPTED: 'Interrupted before computing the requirement fingerprint.',
  INVALID_CONTRACT: 'The input does not satisfy the Requirement contract.',
  YAML_LIMIT: 'The Requirement exceeds the YAML limits.',
};

export function readFailure(error: unknown, command?: 'requirement'): CliResult<never> {
  if (error instanceof GateError) return {ok:false, data:null, warnings:[], errors:[error.toDiagnostic()]};
  let code = error instanceof InfrastructureError ? error.code : undefined;
  if (!code && error instanceof Error && 'code' in error) {
    if (['EACCES','EPERM','EIO','ENOENT','ENOTDIR'].includes(String(error.code))) code = 'FILE_READ_FAILURE';
    if (error.code === 'ERR_ENCODING_INVALID_ENCODED_DATA') code = 'INVALID_UTF8';
  }
  if (!code || !Object.hasOwn(messages, code)) return failedException(error);
  const message = command === 'requirement' && Object.hasOwn(requirementMessages, code)
    ? requirementMessages[code] : messages[code];
  const resource = error instanceof ResourceLimitError ? error.resource : undefined;
  return {ok:false, data:null, warnings:[], errors:[{code,message,...(resource ? {resource} : {})}]};
}
