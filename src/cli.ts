#!/usr/bin/env node
import { parseArguments } from './cli/arguments';
import { packageVersion } from './cli/package';
import { failedException, failure, publishRead, render, success } from './cli/results';
import type { DoctorData, StatusData } from './cli/project';
import type { CliResult } from './types';
import type { ReadData } from './cli/read-project';

const help = `Usage: codexagentharness [--help | --version] [--json]
       codexagentharness status [--root DIRECTORY] [--json]
       codexagentharness doctor [--root DIRECTORY] [--json]
       codexagentharness doctor --root DIRECTORY --installation [--json]
       codexagentharness (validate | graph validate) [--root DIRECTORY] [--json]
       codexagentharness coverage [--root DIRECTORY] [--project-id ID] [--branch BRANCH] [--json]
       codexagentharness (context | impact) TARGET [--root DIRECTORY] [--project-id ID] [--branch BRANCH] [--config-path PATH] [--json]
       codexagentharness index [--root DIRECTORY] [--json]
       codexagentharness init --root DIRECTORY [--config-stdin] [--preview | --review-fingerprint SHA256 --reason REASON] [--json]
       codexagentharness init --root DIRECTORY --native --preview [--json]
       codexagentharness update --root DIRECTORY [--preview | --review-fingerprint SHA256 --reason REASON] [--json]
       codexagentharness update recover --root DIRECTORY [--action rollback|finish --review-fingerprint SHA256 --reason REASON --confirm-quiescent] [--json]
       codexagentharness migrate --root DIRECTORY [--preview | --review-fingerprint SHA256 --reason REASON] [--json]
       codexagentharness requirement fingerprint [--json]
       codexagentharness (bootstrap | sync) prepare --project-id ID [--branch BRANCH] [--config-path PATH] [--root DIRECTORY] [--json]
       codexagentharness (bootstrap | sync) apply (--preview | --fingerprint SHA256 --reason REASON) --project-id ID [--branch BRANCH] [--config-path PATH] [--root DIRECTORY] [--json]
       codexagentharness sync recover --mode bootstrap|incremental [--action rollback|finish|cleanup --fingerprint SHA256 --reason REASON --confirm-quiescent] [--root DIRECTORY] [--json]

TARGET is an exact ID, --path PATH, --keyword TEXT, or --symbol NAME [--in-file PATH].
Sync apply always requires --status pending|synced. Recovery finish requires --project-id ID and permits --branch BRANCH.
Choose --resource-profile legacy|standard|large for Bootstrap, Sync Prepare/Apply, index, validate, graph validate, coverage, context and impact.
Legacy is the default. Standard and Large require an explicit --root. Index also requires --project-id for those profiles.
Standard and Large Prepare and Preview support --report-file ABSOLUTE-PATH for a new file outside the project.
--candidate aliases standard. --expanded-candidate aliases large. Use one selector.
Sync recovery selects its compiled contract from verified recovery evidence.
Example (POSIX): codexagentharness bootstrap apply --preview --project-id example --json < proposal.json
Init preview (POSIX): codexagentharness init --root "/work/my project" --config-stdin --preview --json < harness-config.json
Init preview (CMD): codexagentharness init --root "C:\\work\\my project" --config-stdin --preview --json < harness-config.json

Commands:
  status          Inspect recorded sync metadata
  doctor          Check the runtime, schemas, and project configuration
  init            Install Core resources and five instruction-only Skills (Node.js 24.x)
  init --native --preview  Show a blocked compatibility diagnostic (NATIVE_BINDING_UNVERIFIED)
  requirement fingerprint  Read one Requirement JSON record from noninteractive stdin
  update          Assess installed Core resources or inspect Core upgrade recovery
  migrate         Assess declared data profiles without reading the data
  Release 0.2.0 supports an approved Core resources update from 0.1.0.

Options:
  -h, --help      Show help
  -v, --version   Show version
  --root DIRECTORY  Use the specified project directory
  --json          Emit one JSON result
`;

type Data = { text: string } | { fingerprint: string } | StatusData | DoctorData | ReadData;

async function dispatch(command: ReturnType<typeof parseArguments>['command']): Promise<CliResult<Data>> {
  if (!command) return failure('INVALID_ARGUMENTS');
  switch (command.name) {
    case 'help': return success({ text: help });
    case 'version': return success({ text: packageVersion() });
    case 'status':
    case 'doctor': {
      const { inspectProject }: typeof import('./cli/project') = require('./cli/project');
      return inspectProject(command.name, command.root);
    }
    default: {
      const { readProject }: typeof import('./cli/read-project') = require('./cli/read-project');
      try { return await readProject(command); }
      catch (error) {
        const { readFailure }: typeof import('./cli/read-errors') = require('./cli/read-errors');
        return readFailure(error);
      }
    }
  }
}

function humanText(data: Data): string {
  if ('text' in data) return data.text;
  if ('fingerprint' in data) return data.fingerprint;
  if ('not_checked' in data) return 'Doctor checks passed for Node.js, shipped schemas, project root, sync metadata, and configuration.';
  if (!('state' in data)) {
    const { describeRead }: typeof import('./cli/read-project') = require('./cli/read-project');
    return describeRead(data);
  }
  const record = data.state === null
    ? 'No recorded sync state.'
    : `Recorded sync status: ${data.state.status} (${data.state.phase}, ${data.state.outcome}).`;
  return `Sync metadata is clear and readable.\n${record}\nRecorded status does not establish current source freshness.`;
}

async function main(args: string[]): Promise<void> {
  const first = args[0] === '--json' ? args[1] : args[0];
  if (first === 'update' || first === 'migrate') {
    const { runVersionCommand }: typeof import('./cli/version-command') = require('./cli/version-command');
    const output = await runVersionCommand(args);
    if (output.stdout) process.stdout.write(output.stdout);
    if (output.stderr) process.stderr.write(output.stderr);
    process.exitCode = output.ok ? 0 : 1;
    return;
  }
  if (first === 'doctor' && args.includes('--installation')) {
    const { runInstallationDoctor }: typeof import('./cli/installation-doctor') = require('./cli/installation-doctor');
    const output = await runInstallationDoctor(args);
    if (output.stdout) process.stdout.write(output.stdout);
    if (output.stderr) process.stderr.write(output.stderr);
    process.exitCode = output.ok ? 0 : 1;
    return;
  }
  if (first === 'init') {
    const { runInit }: typeof import('./cli/init') = require('./cli/init');
    const output = await runInit(args);
    if (output.stdout) process.stdout.write(output.stdout);
    if (output.stderr) process.stderr.write(output.stderr);
    process.exitCode = output.ok ? 0 : 1;
    return;
  }
  if (first === 'requirement') {
    const { runRequirementFingerprint }: typeof import('./cli/requirement-fingerprint') = require('./cli/requirement-fingerprint');
    const result = await runRequirementFingerprint(args);
    const { stdout, stderr } = render(result, args.includes('--json'), humanText);
    if (stdout) process.stdout.write(stdout);
    if (stderr) process.stderr.write(stderr);
    process.exitCode = result.ok ? 0 : 1;
    return;
  }
  if (first === 'bootstrap' || first === 'sync' || first === 'index') {
    const json = args.includes('--json');
    let output;
    try {
      const { parseTransactionArguments }: typeof import('./cli/transaction-arguments') = require('./cli/transaction-arguments');
      const command = parseTransactionArguments(args);
      if (command === 'approval-required') {
        output = {...render(failure('APPROVAL_REQUIRED'),json,humanText),ok:false};
      } else if (command) {
        const { runTransaction }: typeof import('./cli/transaction') = require('./cli/transaction');
        output = await runTransaction(command,json);
      } else output = {...render(failure('INVALID_ARGUMENTS'),json,humanText),ok:false};
    } catch (error) {
      output = {...render(failedException(error),json,humanText),ok:false};
    }
    if (output.stdout) process.stdout.write(output.stdout);
    if (output.stderr) process.stderr.write(output.stderr);
    process.exitCode = output.ok ? 0 : 1;
    return;
  }
  const json = args.includes('--json');
  let command: ReturnType<typeof parseArguments>['command'] = null;
  let result: CliResult<Data>;
  try {
    ({ command } = parseArguments(args));
    result = await dispatch(command);
  } catch (error) {
    result = failedException(error);
  }
  const bounded = command && ['validate','graph validate','coverage','context','impact'].includes(command.name);
  const { stdout, stderr, ok } = bounded ? publishRead(result, json, humanText)
    : { ...render(result, json, humanText), ok:result.ok };
  if (stdout) process.stdout.write(stdout);
  if (stderr) process.stderr.write(stderr);
  process.exitCode = ok ? 0 : 1;
}

void main(process.argv.slice(2));
