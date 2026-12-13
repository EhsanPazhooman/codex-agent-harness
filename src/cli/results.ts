import { InfrastructureError } from '../infrastructure/errors';
import { ResourceLimitError } from '../resources/policy';
import type { CliResult, Diagnostic } from '../types';

const messages: Readonly<Record<string, string>> = {
  APPROVAL_REQUIRED: 'Provide explicit approval or use --preview.',
  CLI_OUTPUT_LIMIT: 'The result exceeds the CLI output limit.',
  INVALID_ARGUMENTS: 'Unsupported or invalid arguments. See --help for usage.',
  INVALID_RESOURCE_PROFILE: 'Supported resource profiles are legacy, standard, and large.',
  RESOURCE_PROFILE_CONFLICT: 'Use one resource profile selector, including engineering aliases.',
  INTERNAL_ERROR: 'Unable to execute the CLI.',
  UNSUPPORTED_NODE_VERSION: 'Doctor requires Node.js 24.x.',
  SCHEMA_ASSET_ERROR: 'Unable to load or compile shipped schema assets.',
  DUPLICATE_SCHEMA_ID: 'Shipped schemas contain a duplicate identifier.',
  INVALID_PROJECT_ROOT: 'Project root is missing, inaccessible, or not a directory.',
  MISSING_CONFIG: 'harness.yaml was not found.',
  INVALID_CONFIG: 'harness.yaml does not satisfy the configuration contract.',
  SYMLINK_REJECTED: 'Symbolic links and junctions are not permitted for configuration.',
  PATH_CASE_COLLISION: 'Configuration has ambiguous case variants.',
  PATH_CASE_MISMATCH: 'Configuration casing does not match the filesystem.',
  PATH_OUTSIDE_ROOT: 'Configuration resolves outside the project root.',
  FILE_READ_FAILURE: 'Unable to inspect or read configuration.',
  FILE_TOO_LARGE: 'Configuration exceeds the file size limit.',
  INVALID_UTF8: 'Configuration is not valid UTF-8.',
  INVALID_YAML: 'Configuration is not valid YAML.',
  DUPLICATE_YAML_KEY: 'Configuration contains a duplicate YAML key.',
  YAML_LIMIT: 'Configuration exceeds YAML limits.',
  UNSUPPORTED_SCHEMA_VERSION: 'The schema version is unsupported.',
  INVALID_CONTRACT: 'Sync metadata does not satisfy its contract.',
  SYNC_LOCKED: 'A sync lock is present.',
  RECOVERY_REQUIRED: 'Sync metadata is unsafe, incomplete, or changed during observation.',
};

export function success<T>(data: T, warnings: Diagnostic[] = []): CliResult<T> {
  return { ok: true, data, warnings, errors: [] };
}

export function failure(code: string): CliResult<never> {
  const safeCode = Object.hasOwn(messages, code) ? code : 'INTERNAL_ERROR';
  return { ok: false, data: null, warnings: [], errors: [{ code: safeCode, message: messages[safeCode] }] };
}

export function failedException(error: unknown): CliResult<never> {
  const result = failure(error instanceof InfrastructureError ? error.code : 'INTERNAL_ERROR');
  if (!result.ok && error instanceof ResourceLimitError) result.errors[0].resource = error.resource;
  return result;
}

export function render<T>(result: CliResult<T>, json: boolean, human: (data: T) => string) {
  if (json) return { stdout: `${JSON.stringify(result)}\n`, stderr: '' };
  const warnings = result.warnings.map(({ code, message }) => `Warning (${code}): ${message}\n`).join('');
  if (result.ok) return { stdout: `${human(result.data).trimEnd()}\n`, stderr: warnings };
  const errors = result.errors.map(({ code, message }) => `${code}: ${message}\n`).join('');
  return { stdout: '', stderr: warnings + errors };
}

export function publishRead<T>(result: CliResult<T>, json: boolean, human: (data: T) => string) {
  const serialized = render(result, true, human);
  if (Buffer.byteLength(serialized.stdout) > 4 * 1024 * 1024) {
    return { ...render(failure('CLI_OUTPUT_LIMIT'), json, human), ok:false };
  }
  return { ...(json ? serialized : render(result, false, human)), ok:result.ok };
}
