import { isWellFormedText } from '../contracts/identities';
import { InfrastructureError } from '../infrastructure/errors';
import { installCore, InstallationRefusal, previewCoreInstallation, validReview } from '../installer/executor';
import type { CliResult } from '../types';
import { parseProposal } from './proposal-input';
import { failure, render, success } from './results';

const tokens = new Set(['--root', '--config-stdin', '--preview', '--json', '--review-fingerprint', '--reason', '--native']);
const valued = new Set(['--root', '--review-fingerprint', '--reason']);
function argumentsForInit(args: string[]) {
  if (args.length > 10 || args.some(arg => !arg || arg.includes('\0') || !isWellFormedText(arg) || Buffer.byteLength(arg) > 4096) ||
      args.reduce((sum, arg) => sum + Buffer.byteLength(arg), 0) > 8400) return null;
  const leading = args[0] === '--json';
  const flags = new Map<string, string>(leading ? [['--json', '']] : []);
  for (let i = leading ? 2 : 1; i < args.length; i++) {
    const flag = args[i];
    if (!tokens.has(flag) || flags.has(flag)) return null;
    const value = valued.has(flag) ? args[++i] : '';
    if (valued.has(flag) && (!value || value.startsWith('--'))) return null;
    flags.set(flag, value);
  }
  const root = flags.get('--root');
  const preview = flags.has('--preview');
  const native = flags.has('--native');
  const fingerprint = flags.get('--review-fingerprint');
  const reason = flags.get('--reason');
  if (!root || root.startsWith('-') || (native && flags.has('--config-stdin')) || (fingerprint !== undefined || reason !== undefined) &&
      (preview || !fingerprint || !reason || !validReview(fingerprint, reason))) return null;
  return {root, preview, native, stdin: flags.has('--config-stdin'), review: fingerprint && reason ? {fingerprint, reason} : undefined};
}

const wireLimit = 1024 * 1024;
async function configInput(): Promise<unknown> {
  const fail = (code: string): never => { throw new InfrastructureError(code, 'Installation configuration input refused.'); };
  if (process.stdin.isTTY) return fail('INSTALL_CONFIG_TTY');
  const chunks: Buffer[] = [];
  let length = 0;
  try {
    for await (const chunk of process.stdin) {
      if (!Buffer.isBuffer(chunk)) return fail('INSTALL_CONFIG_INPUT_INVALID');
      length += chunk.length;
      if (length > wireLimit) return fail('INSTALL_CONFIG_INPUT_LIMIT');
      if (chunk.length) chunks.push(chunk);
    }
    const data = parseProposal(new TextDecoder('utf-8', {fatal: true, ignoreBOM: true}).decode(Buffer.concat(chunks, length)));
    if (!data || typeof data !== 'object' || Array.isArray(data)) return fail('INSTALL_CONFIG_INPUT_INVALID');
    return data;
  } catch (error) {
    if (error instanceof InfrastructureError && error.code === 'INSTALL_CONFIG_INPUT_LIMIT') throw error;
    return fail('INSTALL_CONFIG_INPUT_INVALID');
  }
}

const messages: Readonly<Record<string, string>> = {
  INSTALL_CONFIG_TTY: 'Provide one JSON configuration on noninteractive stdin.',
  INSTALL_CONFIG_INPUT_INVALID: 'Configuration stdin must contain one strict UTF-8 JSON object.',
  INSTALL_CONFIG_INPUT_LIMIT: 'Configuration stdin exceeds the 1 MiB wire limit.',
  INSTALL_REVIEW_REQUIRED: 'Preview the plan and acknowledge preservation of existing instructions and ignore rules.',
  INVALID_INSTALL_REVIEW: 'Provide a valid review fingerprint and a bounded single-line reason.',
  INSTALL_REVIEW_MISMATCH: 'Review fingerprint differs from the current plan. Review a fresh preview.',
  INSTALL_ADDITIONS_DEFERRED: 'Adding files to an existing manifest requires a later installer version.',
  INSTALL_STAGING_PRESENT: 'Installer staging remnants require manual review while the project is quiescent.',
  INSTALL_OBSERVATION_CHANGED: 'Installation observations changed. Review a fresh preview.',
  INSTALL_PUBLICATION_UNSUPPORTED: 'This filesystem could not support create-only hardlink publication.',
  INSTALL_IO_FAILURE: 'A filesystem operation failed during installation.',
  INSTALL_ROLLED_BACK: 'Created resources were removed. A new empty .harness directory may remain.',
  INSTALL_ROLLBACK_INCOMPLETE: 'Cleanup was incomplete. Preserve the lease and artifacts for manual review.',
  INSTALL_LOCK_RELEASE_FAILED: 'The genuine lease release could not be verified. Inspect the project before any retry.',
  INSTALL_OUTCOME_UNCERTAIN: 'The manifest may have been published. Inspect the project and lease before any retry.',
  UNSAFE_INSTALL_PATH: 'The selected path is unsafe or its observation is uncertain.',
  INSTALL_OBSERVATION_LIMIT: 'Installation exceeded a bounded observation or staging limit.',
  EMPTY_SOURCE_SCOPE: 'The configuration explicitly includes no source paths.',
  SHARED_DRIFT: 'A shared resource differs from its original installation bytes.',
  CONFIG_CONFLICT: 'Supplied configuration differs from the preserved project configuration.',
  ASSET_UNAVAILABLE: 'A required package asset could not be verified.',
  PACKAGE_VERSION_UNAVAILABLE: 'The installed package version could not be verified.',
  INVALID_MANIFEST: 'The existing manifest does not satisfy Manifest v1.',
  UPGRADE_REQUIRED: 'The manifest records a different framework version.',
  OWNERSHIP_CONFLICT: 'An existing framework destination lacks the required ownership record.',
  OWNED_FILE_CHANGED: 'An owned framework file differs from its recorded bytes.',
  MISSING_OWNED_FILE: 'An owned destination is missing.',
  PACKAGE_HASH_MISMATCH: 'The recorded installation hash differs from the current package asset.',
  CANDIDATE_UNAVAILABLE: 'The proposed resource bytes could not be verified.',
  INSTALL_CORE_INCOMPLETE: 'The current Core installation requires additional resources.',
  NATIVE_PARTIAL_OWNERSHIP: 'The manifest records only part of the fixed Native resource set.',
  NATIVE_CORE_REQUIRED: 'Native installation requires a healthy same-version Core installation.',
  NATIVE_CONFIG_COEXISTENCE_UNVERIFIED: 'Existing or uncertain Native configuration requires review for duplicate hook registration.',
  NATIVE_BINDING_UNVERIFIED: 'Native publication is blocked pending a verified production launcher binding.',
  REVIEW_PROJECT_INSTRUCTIONS: 'Existing project instructions are preserved and remain subject to review.',
  REVIEW_IGNORE_BLOCK: 'Existing ignore rules are preserved and remain subject to review.',
};

export function installationDiagnostic(code: string) {
  if (Object.hasOwn(messages, code)) return {code, message: messages[code]};
  return failure(code).errors[0]!;
}

export async function runInit(args: string[]) {
  const json = args.includes('--json');
  const parsed = argumentsForInit(args);
  type Data = Awaited<ReturnType<typeof installCore | typeof previewCoreInstallation |
    typeof import('../installer/assessment').previewNativeInstallation>>;
  let result: CliResult<Data>;
  if (!parsed) result = failure('INVALID_ARGUMENTS');
  else {
    try {
      let data: Data;
      if (parsed.native) {
        const { previewNativeInstallation }: typeof import('../installer/assessment') = require('../installer/assessment');
        data = await previewNativeInstallation(parsed.root);
        if (!parsed.preview) throw new InstallationRefusal([
          ...(!parsed.review ? ['INSTALL_REVIEW_REQUIRED'] : []), ...new Set(data.blockers.map(issue => issue.code)),
        ]);
      } else {
        const input = parsed.stdin ? await configInput() : undefined;
        data = parsed.preview ? await previewCoreInstallation(parsed.root, input) : await installCore(parsed.root, input, parsed.review);
      }
      const issues = 'plan' in data ? data.plan.warnings : data.warnings;
      result = success(data, issues.map(item => installationDiagnostic(item.code)));
    } catch (error) {
      const codes = error instanceof InstallationRefusal ? error.codes :
        [error instanceof InfrastructureError ? error.code : 'INTERNAL_ERROR'];
      const [first, ...rest] = codes;
      result = {ok: false, data: null, warnings: [], errors: [installationDiagnostic(first ?? 'INTERNAL_ERROR'), ...rest.map(installationDiagnostic)]};
    }
  }
  if (Buffer.byteLength(JSON.stringify(result)) + 1 > 64 * 1024) result = failure('CLI_OUTPUT_LIMIT');
  return {...render(result, json, data => JSON.stringify(data, null, 2)), ok: result.ok};
}
