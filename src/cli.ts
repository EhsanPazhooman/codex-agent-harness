#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { CliResult, Diagnostic } from './types';

const help = `Usage: codexagentharness [--help | --version] [--json]

Options:
  -h, --help     Show help
  -v, --version  Show version
  --json         Emit one JSON result
`;

function run(args: string[]): CliResult<{ text?: string }> {
  const positional = args.filter((arg) => arg !== '--json');
  const invalidJson = args.filter((arg) => arg === '--json').length > 1;
  if (!invalidJson && (positional.length === 0 || (positional.length === 1 && ['-h', '--help'].includes(positional[0])))) {
    return { ok: true, data: { text: help }, warnings: [], errors: [] };
  }
  if (!invalidJson && positional.length === 1 && ['-v', '--version'].includes(positional[0])) {
    const metadata: unknown = JSON.parse(readFileSync(join(__dirname, '..', 'package.json'), 'utf8'));
    if (typeof metadata !== 'object' || metadata === null || !('version' in metadata) || typeof metadata.version !== 'string') {
      throw new Error('Package metadata has no valid version.');
    }
    return { ok: true, data: { text: metadata.version }, warnings: [], errors: [] };
  }
  const error: Diagnostic = { code: 'INVALID_ARGUMENTS', message: `Unsupported or invalid arguments: ${args.join(' ')}` };
  return { ok: false, data: {}, warnings: [], errors: [error] };
}

const args = process.argv.slice(2);
let result: CliResult<{ text?: string }>;
try {
  result = run(args);
} catch {
  result = { ok: false, data: {}, warnings: [], errors: [{ code: 'INTERNAL_ERROR', message: 'Unable to execute the CLI.' }] };
}
if (args.includes('--json')) {
  process.stdout.write(`${JSON.stringify(result)}\n`);
} else if (result.ok) {
  process.stdout.write(`${result.data.text?.replace(/\n$/, '') ?? ''}\n`);
} else {
  process.stderr.write(`${result.errors.map((error) => `${error.code}: ${error.message}`).join('\n')}\n`);
}
process.exitCode = result.ok ? 0 : 1;
