const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { parse: parseYaml } = require('yaml');
const { parse: parseSfc, compileScript, compileTemplate } = require('@vue/compiler-sfc');
const { createScenario } = require('./fixtures/ip18-c1/scenario.cjs');

const repo = path.resolve(__dirname, '..');
const cli = path.join(repo, 'dist', 'cli.js');
const compiler = require.resolve('typescript/bin/tsc');
const fixtureApproval = 'Synthetic fixture decision approving the exact preview and reviewed inputs.';
const snapshot = '.harness/source-snapshot.yaml';
const knowledge = 'project-knowledge/';
const reqPath = knowledge + 'requirements/display-name.yaml';
const notePath = 'evidence/application-tests.json';
const digest = value => 'sha256:' + createHash('sha256').update(value).digest('hex');
const wire = value => Buffer.from(JSON.stringify(value));
const record = (id, type, title, description, details = {}) =>
  ({ schema_version: 1, id, type, title, description, evidence: [], ...details });
const located = (destination, model) => ({ path: knowledge + destination, record: model });
const edge = (from, relation, to, evidence = []) => ({ from, relation, to, origin: 'semantic_review', evidence });

async function inventory(root) {
  const entries = {};
  async function visit(relative) {
    for (const entry of (await fs.readdir(path.join(root, relative), { withFileTypes: true }))
      .sort((a, b) => a.name.localeCompare(b.name))) {
      const leaf = relative ? relative + '/' + entry.name : entry.name;
      if (entry.isDirectory()) {
        entries[leaf] = { type: 'directory' };
        await visit(leaf);
      } else {
        assert.ok(entry.isFile(), leaf);
        const bytes = await fs.readFile(path.join(root, leaf));
        entries[leaf] = { size: bytes.length, sha256: digest(bytes) };
      }
    }
  }
  await visit('');
  return entries;
}

async function fixture(t, name) {
  const parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'ip18-c1-')));
  const root = path.join(parent, name);
  const config = await createScenario(root, name);
  assert.equal(await fs.realpath(root), root);
  t.after(() => fs.rm(parent, { recursive: true, force: true }));
  const at = file => path.join(root, file);
  const read = file => fs.readFile(at(file));
  const exists = async file => fs.lstat(at(file)).then(() => true, error => {
    if (error.code === 'ENOENT') return false;
    throw error;
  });
  const frontend = name !== 'backend';
  const backend = name !== 'frontend';
  const project = ['--project-id', 'c1-' + name, '--branch', 'fixture'];
  const analysis = frontend ? ['--config-path', 'frontend/jsconfig.json'] : [];
  const evidenceDir = process.env.IP18_C1_EVIDENCE;
  const events = [];
  const substitutions = [[root, '<FIXTURE>'], [parent, '<SCRATCH>'], [repo, '<HARNESS>']];
  const redact = text => substitutions.reduce((value, [local, label]) =>
    value.replaceAll(local, label).replaceAll(local.replaceAll('\\', '/'), label), text);
  const evidence = async (label, value) => {
    if (!evidenceDir) return;
    const body = JSON.parse(JSON.stringify(value), (_, field) => typeof field === 'string' ? redact(field) : field);
    await fs.writeFile(path.join(evidenceDir, name + '-' + label + '.json'), JSON.stringify(body, null, 2) + '\n');
  };
  const cliEnv = process.platform === 'win32' ? { SystemRoot: process.env.SystemRoot } : {};
  async function run(label, args, input, failure) {
    const argv = [...args, '--root', root, '--json'];
    const result = spawnSync(process.execPath, [cli, ...argv], {
      cwd: root, env: cliEnv, input, encoding: 'utf8', timeout: 30000, maxBuffer: 18 * 1024 * 1024,
      windowsHide: true,
    });
    let envelope;
    try { envelope = JSON.parse(result.stdout); } catch { envelope = null; }
    const receipt = { label, argv, exit: result.status, signal: result.signal, error: result.error?.code,
      inputSha256: input && digest(input), stderr: result.stderr, envelope };
    if (!envelope) receipt.unparsedStdout = result.stdout;
    events.push(receipt);
    await evidence('receipts', events);
    assert.ifError(result.error);
    assert.equal(result.status, failure ? 1 : 0, label + ' ' + JSON.stringify(envelope));
    assert.equal(result.stderr, '', label);
    assert.ok(envelope && Array.isArray(envelope.warnings) && Array.isArray(envelope.errors), label);
    assert.deepEqual(Object.keys(envelope), ['ok', 'data', 'warnings', 'errors'], label);
    assert.equal(envelope.ok, !failure, label);
    if (failure) {
      assert.equal(envelope.data, null);
      assert.equal(envelope.errors[0]?.code, failure);
    } else assert.deepEqual(envelope.errors, [], label);
    return envelope.data;
  }
  const capture = async label => {
    const tree = await inventory(root);
    await evidence(label, tree);
    return tree;
  };
  return { name, root, parent, config, at, read, exists, frontend, backend, project, analysis, run, evidence,
    capture, redact, cliEnv, yaml: async file => parseYaml((await read(file)).toString()) };
}

async function install(f) {
  const before = await f.capture('initial');
  const input = wire(f.config);
  await f.evidence('config-input', f.config);
  const preview = await f.run('init-preview', ['init', '--config-stdin', '--preview'], input);
  assert.equal(preview.execution, 'review_required');
  assert.deepEqual(await inventory(f.root), before);
  const result = await f.run('init', ['init', '--config-stdin', '--review-fingerprint',
    preview.reviewFingerprint, '--reason', 'Preserve the exact synthetic AGENTS.md.'], input);
  assert.equal(result.outcome, 'installed');
  assert.equal(result.sharedReviewAcknowledged, true);
  const installed = await f.capture('installed');
  for (const [file, observed] of Object.entries(before)) assert.deepEqual(installed[file], observed, file);
  const manifest = await f.yaml('.harness/manifest.yaml');
  assert.equal(manifest.schema_version, 1);
  assert.deepEqual(manifest.files.filter(item => item.owner === 'framework').map(item => item.path).sort(), [
    ...['bootstrap', 'develop', 'requirements', 'review', 'sync'].map(skill => '.agents/skills/project-' + skill + '/SKILL.md'),
    '.harness/semantic-contract.md',
  ]);
  for (const item of manifest.files) {
    assert.equal(installed[item.path].sha256, item.installed_hash);
    if (item.owner === 'shared') assert.ok(['harness.yaml', '.gitignore'].includes(item.path));
  }
  assert.equal(await f.exists('.codex'), false);
  const doctor = await f.run('installation-doctor', ['doctor', '--installation']);
  assert.equal(doctor.coreInstalled, true);
  assert.equal(doctor.nativeVerified, false);
  const repeat = await f.run('repeat-init', ['init']);
  assert.equal(repeat.outcome, 'unchanged');
  assert.deepEqual(repeat.created, []);
  const native = await f.run('native-preview', ['init', '--native', '--preview']);
  assert.equal(native.execution, 'blocked');
  assert.equal(native.reviewFingerprint, null);
  assert.ok(native.blockers.some(issue => issue.code === 'NATIVE_BINDING_UNVERIFIED'));
  assert.deepEqual(await inventory(f.root), installed);
  assert.equal((await f.run('pre-bootstrap-status', ['status'])).state, null);
  assert.equal((await f.run('pre-bootstrap-doctor', ['doctor'])).checks.node, 'passed');
  assert.equal((await f.run('pre-bootstrap-coverage', ['coverage', ...f.project])).coverage.baseline_state, 'absent');
  assert.equal(await f.exists(snapshot), false);
}

async function applicationTests(f, phase, extended = false) {
  const receipts = [];
  const before = await inventory(f.root);
  const inputs = Object.entries(before).filter(([file, info]) =>
    info.sha256 && (file.startsWith('backend/') || file.startsWith('frontend/')))
    .map(([file, info]) => ({ path: file, hash: info.sha256 }));
  async function execute(executable, args, env = f.cliEnv) {
    const result = spawnSync(executable, args, {
      cwd: f.root, env, encoding: 'utf8', maxBuffer: 256 * 1024, timeout: 60000, windowsHide: true,
    });
    receipts.push({ executable, args, exit: result.status, signal: result.signal, error: result.error?.code,
      stdout: result.stdout, stderr: result.stderr });
    await f.evidence(phase + '-application-tools', receipts);
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stdout + result.stderr);
    return result.stdout;
  }
  const output = {};
  if (f.backend) {
    const selected = process.env.IP18_C1_DOTNET ?? (process.platform === 'win32' ?
      path.join(process.env.ProgramFiles, 'dotnet', 'dotnet.exe') : '/usr/share/dotnet/dotnet');
    let dotnet;
    try { dotnet = await fs.realpath(selected); }
    catch {
      await f.evidence(phase + '-tool-unavailable', { gate: 'C# compile and execution', reason: 'No selected .NET executable' });
      assert.fail('C# runtime gate NOT RUN: select the existing .NET SDK executable with IP18_C1_DOTNET.');
    }
    const artifacts = path.join(f.parent, 'artifacts');
    const dotnetHome = path.join(f.parent, 'dotnet-home');
    await fs.mkdir(dotnetHome, { recursive: true });
    const osEnv = Object.fromEntries(['SystemDrive', 'windir', 'ProgramFiles', 'ProgramFiles(x86)',
      'CommonProgramFiles', 'CommonProgramFiles(x86)', 'OS', 'PROCESSOR_ARCHITECTURE']
      .filter(name => process.env[name] !== undefined).map(name => [name, process.env[name]]));
    const env = { ...f.cliEnv, ...osEnv, DOTNET_CLI_HOME: dotnetHome, DOTNET_CLI_TELEMETRY_OPTOUT: '1',
      DOTNET_SKIP_FIRST_TIME_EXPERIENCE: '1', DOTNET_NOLOGO: '1', DOTNET_GENERATE_ASPNET_CERTIFICATE: 'false',
      DOTNET_CLI_WORKLOAD_UPDATE_NOTIFY_DISABLE: 'true', DOTNET_CLI_USE_MSBUILD_SERVER: '0',
      DOTNET_ADD_GLOBAL_TOOLS_TO_PATH: 'false', MSBuildEnableWorkloadResolver: 'false',
      NUGET_PACKAGES: path.join(f.parent, 'nuget'),
      ...(process.platform === 'win32' ? {
        TEMP: f.parent, TMP: f.parent, USERPROFILE: dotnetHome, APPDATA: dotnetHome,
        LOCALAPPDATA: dotnetHome, ProgramData: dotnetHome, ALLUSERSPROFILE: dotnetHome,
      } : { TMPDIR: f.parent, HOME: dotnetHome }) };
    const build = ['backend/Profile.csproj', '--artifacts-path', artifacts];
    await execute(dotnet, ['--version'], env);
    await execute(dotnet, ['restore', ...build, '--configfile', 'backend/NuGet.Config'], env);
    await execute(dotnet, ['build', ...build, '--no-restore', '--disable-build-servers', '-p:UseSharedCompilation=false'], env);
    const assembly = path.join(artifacts, 'bin', 'Profile', 'debug', 'Profile.dll');
    output.backend = (await execute(dotnet, [assembly], env)).trim().split(/\r?\n/);
    assert.equal(output.backend.length, extended ? 6 : 3);
    assert.ok(output.backend.every(line => line.startsWith('PASS ')));
  }
  if (f.frontend) {
    await execute(process.execPath, [compiler, '-p', 'frontend/tsconfig.json']);
    const source = (await f.read('frontend/ProfileCard.vue')).toString();
    const { descriptor, errors } = parseSfc(source, { filename: 'ProfileCard.vue' });
    assert.deepEqual(errors, []);
    const script = compileScript(descriptor, { id: 'profile-card' });
    const template = compileTemplate({ source: descriptor.template.content, filename: 'ProfileCard.vue', id: 'profile-card',
      compilerOptions: { bindingMetadata: script.bindings } });
    assert.deepEqual(template.errors, []);
    assert.match(template.code, /profileLabel/);
    const runtime = await execute(process.execPath, ['--test', '--test-reporter=tap', 'frontend/profile.test.cjs']);
    assert.match(runtime, extended ? /# pass 2\b/ : /# pass 1\b/);
    output.frontend = {
      runtime: runtime.split(/\r?\n/).filter(line => /^ok \d|^# (tests|pass|fail) /.test(line)),
      sfc: 'Vue SFC script and template compilation passed. The application behavior tests execute the shared TypeScript client and label function.',
    };
  }
  assert.deepEqual(await inventory(f.root), before, 'Application tools must leave the fixture unchanged');
  await fs.mkdir(f.at('evidence'), { recursive: true });
  const bytes = wire({ phase, scope: 'Synthetic local profile application', inputs, output });
  await fs.writeFile(f.at(notePath), bytes);
  await f.evidence(phase + '-application-evidence', { relativePath: notePath, sha256: digest(bytes), inputs, output });
  return { kind: 'test_run', path: notePath, hash: digest(bytes), inputs, result: 'supports',
    details: 'Reviewed actual local assertions against the exact named application inputs. SQL deployment is outside this observation.' };
}

const sourceEvidence = async (f, file, details, kind = 'source_review') =>
  ({ kind, path: file, hash: digest(await f.read(file)), result: 'supports', details });

async function decision(f, kind, before, after, reason) {
  // The fingerprint helper deliberately accepts no root flag. Its cwd is the disposable fixture.
  async function fingerprint(proposal) {
    const input = wire(proposal);
    const result = spawnSync(process.execPath, [cli, 'requirement', 'fingerprint', '--json'],
      { cwd: f.root, env: f.cliEnv, input, encoding: 'utf8', timeout: 10000, maxBuffer: 65536, windowsHide: true });
    await f.evidence('fingerprint-' + kind + '-' + proposal.status, {
      argv: ['requirement', 'fingerprint', '--json'], exit: result.status, stderr: result.stderr,
      stdout: result.stdout, input: proposal, inputSha256: digest(input),
    });
    assert.ifError(result.error);
    assert.equal(result.status, 0);
    assert.equal(result.stderr, '');
    const envelope = JSON.parse(result.stdout);
    assert.deepEqual(Object.keys(envelope), ['ok', 'data', 'warnings', 'errors']);
    assert.equal(envelope.ok, true);
    assert.deepEqual(envelope.warnings, []);
    assert.deepEqual(envelope.errors, []);
    assert.match(envelope.data.fingerprint, /^sha256:[a-f0-9]{64}$/);
    return envelope.data.fingerprint;
  }
  return { kind, previous: await fingerprint(before), proposed: await fingerprint(after), reason };
}

const reviews = (observation, files) => observation.inventory.files.filter(row => files.includes(row.path))
  .map(row => {
    assert.equal(row.read_status, 'hashed');
    return { path: row.path, hash: row.hash, review_levels: ['semantic', 'traceability'],
      reason: 'Fixture review of exact bytes and known scenario links. No structural or dependency credit claimed here.' };
  });

async function transaction(f, mode, label, proposal) {
  const context = [...f.project, ...f.analysis];
  const flags = mode === 'sync' ? ['--status', 'pending'] : [];
  const argv = [mode, 'apply', ...context, ...flags];
  const input = wire(proposal);
  await f.evidence(label + '-proposal', { exactUtf8: input.toString(), sha256: digest(input) });
  const before = await f.capture(label + '-before');
  const preview = await f.run(label + '-preview', [...argv, '--preview'], input);
  assert.equal(preview.proposalSha256, digest(input));
  assert.match(preview.approvalFingerprint, /^sha256:[a-f0-9]{64}$/);
  assert.notEqual(preview.coreFingerprint, preview.approvalFingerprint);
  assert.equal(preview.approvalRequired, true);
  assert.equal(preview.baselineAccepted, false);
  assert.equal(preview.lockHeld, false);
  assert.equal(preview.requestedStatus, 'pending');
  assert.deepEqual(await inventory(f.root), before, label + ' preview endpoint');
  const approve = seen => [...argv, '--fingerprint', seen.approvalFingerprint, '--reason', fixtureApproval];
  if (label === 'display-verification') {
    const reformatted = Buffer.concat([input, Buffer.from('\n')]);
    await f.evidence(label + '-unapproved-bytes', { exactUtf8: reformatted.toString(), sha256: digest(reformatted) });
    await f.run(label + '-refuse-unapproved-bytes', approve(preview), reformatted, 'APPROVAL_MISMATCH');
    assert.deepEqual(await inventory(f.root), before);
    const repeated = await f.run(label + '-recheck-preview', [...argv, '--preview'], input);
    assert.equal(repeated.approvalFingerprint, preview.approvalFingerprint);
  }
  await f.evidence(label + '-fixture-approval', { approvalFingerprint: preview.approvalFingerprint,
    proposalSha256: digest(input), reason: fixtureApproval, requestedStatus: 'pending', fixtureOnly: true });
  const result = await f.run(label + '-apply', approve(preview), input);
  assert.equal(result.approvalFingerprint, preview.approvalFingerprint);
  assert.equal(result.baselineAccepted, true);
  assert.equal(result.status, 'pending');
  assert.equal(result.synced, false);
  if (mode === 'sync') assert.equal(result.outcome, 'committed');
  for (const transient of ['.harness/sync-state.lock.yaml', '.harness/sync-staging']) {
    assert.equal(await f.exists(transient), false, transient);
  }
  const after = await f.capture(label + '-after');
  for (const [file, observed] of Object.entries(before)) {
    if (!file.startsWith('.harness/') && !file.startsWith(knowledge)) {
      assert.deepEqual(after[file], observed, label + ' preserves ' + file);
    }
  }
  return preview.candidate;
}

function syncProposal(prep) {
  return { records: prep.records, semanticGraph: prep.semanticGraph, reviews: [], recordRemovals: [], requirementChanges: [] };
}

async function readModel(f, label, target = 'FEAT-PROFILE') {
  const before = await inventory(f.root);
  const context = await f.run(label + '-context', ['context', target, ...f.project, ...f.analysis]);
  assert.equal(context.seed?.id, target);
  assert.ok(context.nodes.length <= 40 && context.nodes.every(node => node.depth <= 4));
  assert.equal(context.observationAdequacy, 'unknown');
  assert.ok(!context.nodes.some(node => node.id === 'FEAT-STOCK' || /unrelated\.(cs|ts)$/i.test(node.id)));
  const impact = await f.run(label + '-impact', ['impact', target, ...f.project, ...f.analysis]);
  assert.equal(impact.seed?.id, target);
  assert.ok(impact.nodes.length <= 40 && impact.nodes.every(node => node.depth <= 4));
  assert.ok(!impact.nodes.some(node => node.id === 'FEAT-STOCK' || /unrelated\.(cs|ts)$/i.test(node.id)));
  assert.ok(impact.nodes.some(node => node.classification === 'traceability_review'));
  const validate = await f.run(label + '-validate', ['validate']);
  assert.deepEqual(validate.checks, { schema: true, references: true, databaseIntegrity: true });
  assert.equal(validate.sourceFreshnessChecked, false);
  assert.deepEqual(await f.run(label + '-graph-validate', ['graph', 'validate']), validate);
  const coverage = await f.run(label + '-coverage', ['coverage', ...f.project]);
  assert.equal(coverage.coverage.baseline_state, 'compatible');
  assert.equal(coverage.comparison.status, 'compared');
  const status = await f.run(label + '-status', ['status']);
  assert.equal(status.state.status, 'pending');
  assert.deepEqual(await inventory(f.root), before);
  return { context, impact, coverage };
}

async function bootstrap(f) {
  const runtime = await applicationTests(f, 'initial');
  const before = await inventory(f.root);
  const prep = (await f.run('bootstrap-prepare', ['bootstrap', 'prepare', ...f.project, ...f.analysis])).preparation;
  assert.deepEqual(await inventory(f.root), before);
  const observedHashes = new Map(prep.inventory.files.map(file => [file.path, file.hash]));
  for (const ref of [runtime, ...runtime.inputs]) assert.equal(observedHashes.get(ref.path), ref.hash, ref.path);
  assert.equal(prep.baselineAccepted, false);
  assert.equal(prep.baselineState, 'not_checked');
  if (f.backend) assert.equal(prep.analysis.files.find(file => file.path === 'backend/Profile.cs').status, 'unsupported');
  if (f.frontend) {
    assert.equal(prep.analysis.dependency_resolution, 'attempted');
    assert.equal(prep.analysis.files.find(file => file.path === 'frontend/ProfileCard.vue').status, 'partial');
    assert.ok(prep.analysis.diagnostics.some(item => item.path === 'frontend/ProfileCard.vue' &&
      item.reason === 'sfc_semantics_unsupported'));
    assert.ok(prep.structuralGraph.edges.some(item => item.from === 'FILE:frontend/ProfileCard.vue' &&
      item.relation === 'IMPORTS' && item.to === 'FILE:frontend/profile-api.ts'));
  }
  const scope = [
    ...(f.backend ? ['backend/Profile.cs', 'backend/ProfileDto.cs', 'backend/ProfileService.cs', 'backend/ProfileRepository.cs'] : []),
    ...(f.frontend ? ['frontend/ProfileCard.vue', 'frontend/profile-api.ts', 'frontend/types.ts'] : []),
  ];
  const feature = record('FEAT-PROFILE', 'feature', 'User profile', 'Find one synthetic profile and preserve its legacy name.', {
    evidence: [runtime],
  });
  const legacyDraft = record('REQ-PROFILE', 'requirement', 'Legacy profile behavior',
    'Preserve synthetic profile identity and name for existing clients.',
    { status: 'draft', acceptance_criteria: ['A known profile preserves id and name.'] });
  const approved = { ...legacyDraft, status: 'approved' };
  const approval = await decision(f, 'approval', legacyDraft, approved, 'Fixture approval of existing profile behavior.');
  const unrelated = f.frontend ? 'frontend/unrelated.ts' : 'backend/Unrelated.cs';
  const records = [
    located('global.yaml', record('PRJ-C1', 'project', 'Profile fixture', 'Synthetic local profile reading.',
      { scope_summary: 'Profile behavior and a separate stock calculation.' })),
    located('features/profile.yaml', feature),
    located('features/stock.yaml', record('FEAT-STOCK', 'feature', 'Stock summary', 'Calculate remaining stock independently.')),
    located('requirements/profile.yaml', approved),
  ];
  const implementation = await Promise.all(scope.map(async file =>
    edge(feature.id, 'IMPLEMENTED_AT', 'FILE:' + file, [await sourceEvidence(f, file, 'Reviewed this file as part of the local profile path.')])));
  const edges = [
    edge(feature.id, 'SPECIFIED_BY', approved.id), ...implementation,
    edge('FEAT-STOCK', 'IMPLEMENTED_AT', 'FILE:' + unrelated),
  ];
  if (f.name === 'mixed') {
    records.push(located('apis/profile.yaml', record('API-PROFILE', 'api', 'Read profile contract',
      'Fixture service DTO and frontend route contract. No HTTP server is run.',
      { method: 'GET', route: '/profiles/{id}', response: 'id and name' })));
    records.push(located('database/tables/user-profile.yaml', record('TBL-PROFILE', 'database_table',
      'User profile storage shape', 'Inert DDL creates the legacy shape.', {
        name: 'user_profile', schema_coverage: 'ddl_reviewed', constraints: [{ type: 'primary_key', columns: ['id'] }],
        indexes: [], columns: [{ name: 'id', type: 'TEXT', nullable: false }, { name: 'name', type: 'TEXT', nullable: false }],
        evidence: [await sourceEvidence(f, 'database/schema.sql', 'Reviewed the inert CREATE TABLE input.', 'ddl_review')],
      })));
    edges.push(edge(feature.id, 'EXPOSED_BY', 'API-PROFILE'),
      edge('API-PROFILE', 'IMPLEMENTED_AT', 'FILE:backend/ProfileDto.cs'),
      edge('API-PROFILE', 'IMPLEMENTED_AT', 'FILE:frontend/profile-api.ts'));
  }
  const proposal = { records, semanticGraph: { schema_version: 1, edges }, reviews: reviews(prep, scope),
    requirementApprovals: [{ draft: legacyDraft, decisions: [approval] }] };
  const accepted = await transaction(f, 'bootstrap', 'bootstrap', proposal);
  await f.evidence('bootstrap-feature-evaluation', {
    feature, scope: prep.inventory.scope, exclusions: prep.inventory.exclusions,
    inventory: prep.inventory.files,
    evaluations: accepted.evidence.filter(item => item.recordId === feature.id),
  });
  assert.equal(accepted.counts.records, records.length);
  assert.equal(accepted.pending.adequacy, 'unknown');
  assert.ok(accepted.currentCoverage.baseline_state === 'absent');
  assert.ok(accepted.evidence.some(item => item.recordId === feature.id && item.evaluation.status === 'verified'));
  for (const file of [snapshot, '.harness/source-inventory.yaml', '.harness/source-graph.yaml', '.harness/coverage.yaml',
    knowledge + 'graph/relationships.yaml']) assert.ok(await f.exists(file), file);
  const observed = await readModel(f, 'bootstrap-accepted');
  assert.ok(scope.every(file => observed.context.nodes.some(node => node.id === 'FILE:' + file)));
  await f.run('index', ['index']);
  assert.ok(await f.exists('.harness/index.yaml'));
  const indexed = await inventory(f.root);
  assert.equal((await f.run('index-repeat', ['index'])).changed, false);
  assert.deepEqual(await inventory(f.root), indexed);
}

async function simpleSync(f) {
  const file = f.backend ? 'backend/ProfileService.cs' : 'frontend/profile-api.ts';
  const unrelated = await f.read(f.frontend ? 'frontend/unrelated.ts' : 'backend/Unrelated.cs');
  const oldSnapshot = await f.read(snapshot);
  const before = await f.read(file);
  await fs.writeFile(f.at(file), Buffer.concat([before, Buffer.from('\n// Profile behavior is covered by the local fixture.\n')]));
  const observed = await readModel(f, 'changed');
  assert.ok(observed.coverage.comparison.changes.some(change => change.path === file && change.kind === 'modified'));
  const featureClaim = observed.context.verification.entries.find(entry =>
    entry.claim.kind === 'node' && observed.context.nodes[entry.claim.index].id === 'FEAT-PROFILE');
  assert.equal(featureClaim?.evaluation.status, 'stale');
  assert.deepEqual(await f.read(snapshot), oldSnapshot);
  const result = await applicationTests(f, 'changed');
  const prep = (await f.run('sync-prepare', ['sync', 'prepare', ...f.project, ...f.analysis])).preparation;
  const proposal = syncProposal(prep);
  proposal.records.find(item => item.record.id === 'FEAT-PROFILE').record.evidence = [result];
  const link = proposal.semanticGraph.edges.find(item => item.from === 'FEAT-PROFILE' && item.to === 'FILE:' + file);
  link.evidence = [await sourceEvidence(f, file, 'Reviewed the exact documentation-only source change.')];
  proposal.reviews = reviews(prep, [file, notePath]);
  await transaction(f, 'sync', 'sync-source', proposal);
  assert.notDeepEqual(await f.read(snapshot), oldSnapshot);
  assert.deepEqual(await f.read(f.frontend ? 'frontend/unrelated.ts' : 'backend/Unrelated.cs'), unrelated);
  assert.equal((await readModel(f, 'sync-final')).coverage.comparison.changes.find(change => change.path === file).kind, 'unchanged');
}

async function displayName(f) {
  const migration = 'database/001-display-name.sql';
  const dto = 'backend/ProfileDto.cs';
  const card = 'frontend/ProfileCard.vue';
  const modelPaths = ['backend/Profile.cs', dto, 'backend/ProfileService.cs', 'frontend/types.ts', 'frontend/profile-api.ts', card];
  const testSources = ['backend/ProfileTests.cs', 'frontend/profile.test.cjs'];
  const draft = record('REQ-DISPLAY-NAME', 'requirement', 'Optional display name',
    'Expose an optional display_name across the fixture API and UI while preserving the original name.', {
      status: 'draft',
      acceptance_criteria: [
        'The C# DTO emits display_name as a string when set and null when unset, preserving id and name.',
        'The UI uses display_name when present and falls back to name for null or omitted values.',
        'The proposed additive SQL migration declares a nullable text display_name and leaves existing columns unchanged.',
      ],
    });
  const prep = async label => (await f.run(label + '-prepare', ['sync', 'prepare', ...f.project, ...f.analysis])).preparation;
  const afterDraft = syncProposal(await prep('display-draft'));
  afterDraft.records.push({ path: reqPath, record: draft });
  afterDraft.semanticGraph.edges.push(edge('FEAT-PROFILE', 'SPECIFIED_BY', draft.id));
  await transaction(f, 'sync', 'display-draft', afterDraft);
  assert.equal((await f.yaml(reqPath)).status, 'draft');

  const approved = { ...draft, status: 'approved' };
  const afterApproval = syncProposal(await prep('display-approval'));
  afterApproval.records.find(item => item.path === reqPath).record = approved;
  const rejected = await f.capture('display-no-decision-before');
  await f.run('display-approval-without-decision', ['sync', 'apply', '--preview', '--status', 'pending',
    ...f.project, ...f.analysis], wire(afterApproval), 'INVALID_CONTRACT');
  await f.evidence('display-no-decision-input', { exactUtf8: wire(afterApproval).toString(), sha256: digest(wire(afterApproval)) });
  assert.deepEqual(await inventory(f.root), rejected);
  afterApproval.requirementChanges.push({ id: draft.id, decisions: [
    await decision(f, 'approval', draft, approved, 'Fixture approval of wire compatibility, display fallback and static DDL scope.'),
  ] });
  await transaction(f, 'sync', 'display-approval', afterApproval);
  assert.equal((await f.yaml(reqPath)).status, 'approved');
  const initialImpact = await readModel(f, 'display-before-edit');
  for (const file of modelPaths) assert.ok(initialImpact.impact.nodes.some(node => node.id === 'FILE:' + file), file);
  assert.ok(initialImpact.impact.nodes.some(node => node.id === draft.id));

  const changes = {
    'backend/Profile.cs': ['string Name);', 'string Name, string? DisplayName = null);'],
    [dto]: ['string Name);', 'string Name,\n    [property: JsonPropertyName("display_name")] string? DisplayName);'],
    'backend/ProfileService.cs': ['new(profile.Id, profile.Name)', 'new(profile.Id, profile.Name, profile.DisplayName)'],
    'backend/ProfileTests.cs': ['"API preserves the legacy name");', [
      '"API preserves the legacy name");',
      'Verify(document.RootElement.GetProperty("display_name").ValueKind == JsonValueKind.Null, "Unset display_name is null");',
      'repository.Save(new Profile("u2", "Grace", "G. Hopper"));',
      'using var named = JsonDocument.Parse(JsonSerializer.Serialize(service.Get("u2")));',
      'Verify(named.RootElement.GetProperty("display_name").GetString() == "G. Hopper", "API emits display_name");',
      'Verify(named.RootElement.GetProperty("name").GetString() == "Grace", "API retains name with display_name");',
    ].join('\n')],
    'frontend/types.ts': ['name: string;', 'name: string;\n  display_name?: string | null;'],
    'frontend/profile-api.ts': ['return profile.name;', 'return profile.display_name ?? profile.name;'],
    [card]: ['<article><h2>', '<article aria-label="User profile"><h2>'],
    'frontend/profile.test.cjs': ['  assert.equal(profileLabel(profile), \'Ada\');', [
      "  assert.equal(profileLabel(profile), 'Ada');",
      '});',
      '',
      "test('label prefers display_name and falls back to name for null', async () => {",
      "  const { profileLabel } = await import('./profile-api.ts');",
      "  assert.equal(profileLabel({ id: 'u1', name: 'Ada', display_name: 'Ada L.' }), 'Ada L.');",
      "  assert.equal(profileLabel({ id: 'u1', name: 'Ada', display_name: null }), 'Ada');",
    ].join('\n')],
  };
  for (const [file, [old, replacement]] of Object.entries(changes)) {
    const body = (await f.read(file)).toString();
    assert.equal(body.split(old).length, 2, file);
    await fs.writeFile(f.at(file), body.replace(old, replacement));
  }
  await fs.writeFile(f.at(migration), 'ALTER TABLE user_profile ADD COLUMN display_name TEXT NULL;\n', { flag: 'wx' });
  const observed = await readModel(f, 'display-source-change');
  const observedPaths = observed.coverage.comparison.changes.filter(change => change.kind !== 'unchanged');
  assert.ok(observedPaths.some(change => change.path === dto && change.kind === 'modified'));
  assert.ok(observedPaths.some(change => change.path === migration && change.kind === 'added'));
  const originalSchema = await f.read('database/schema.sql');
  const app = await applicationTests(f, 'display-implemented', true);
  const reviewedInputs = [...modelPaths.filter(file => file !== dto), ...testSources, 'database/schema.sql', migration];
  const claimEvidence = async () => ({
    ...await sourceEvidence(f, dto, 'Reviewed DTO JSON names, optional model/service forwarding, the UI fallback, ' +
      'and the additive nullable text migration. SQL evidence covers file contents only.'),
    inputs: await Promise.all(reviewedInputs.map(async file => ({ path: file, hash: digest(await f.read(file)) }))),
  });
  const implementationEvidence = await claimEvidence();
  const implemented = { ...approved, status: 'implemented', evidence: [implementationEvidence, { ...app, result: 'partial' }] };
  const afterImplementation = syncProposal(await prep('display-implementation'));
  afterImplementation.records.find(item => item.path === reqPath).record = implemented;
  afterImplementation.records.find(item => item.record.id === 'API-PROFILE').record.response = 'id, name and nullable display_name';
  afterImplementation.records.find(item => item.record.id === 'FEAT-PROFILE').record.evidence = [app];
  const table = afterImplementation.records.find(item => item.record.id === 'TBL-PROFILE').record;
  table.columns.push({ name: 'display_name', type: 'TEXT', nullable: true });
  const ddl = await sourceEvidence(f, migration, 'Reviewed the fixture addition of a nullable text column.', 'ddl_review');
  table.evidence.push(ddl);
  afterImplementation.records.push(located('database/migrations/display-name.yaml',
    record('MIG-DISPLAY-NAME', 'migration', 'Nullable display name', 'Proposed additive migration, never executed.',
      { operation: 'add nullable display_name to user_profile', evidence: [ddl] })));
  const addLinks = async proposal => {
    for (const item of proposal.semanticGraph.edges) {
      const file = item.to.startsWith('FILE:') && item.to.slice(5);
      if (item.from === 'FEAT-PROFILE' && Object.hasOwn(changes, file)) {
        item.evidence = [await sourceEvidence(f, file, 'Reviewed the current user profile implementation path.')];
      }
    }
  };
  await addLinks(afterImplementation);
  afterImplementation.semanticGraph.edges.push(...modelPaths.map(file => edge(draft.id, 'IMPLEMENTED_AT', 'FILE:' + file)));
  afterImplementation.semanticGraph.edges.push(edge('MIG-DISPLAY-NAME', 'MODIFIES', 'TBL-PROFILE', [ddl]));
  afterImplementation.reviews = reviews(await prep('display-implementation-review'), [...modelPaths, ...testSources, migration, notePath]);
  afterImplementation.requirementChanges.push({ id: draft.id, decisions: [
    await decision(f, 'implementation', approved, implemented, 'Fixture source review and local application assertions support implementation.'),
  ] });
  const implementation = await transaction(f, 'sync', 'display-implementation', afterImplementation);
  assert.equal(implementation.evidence.find(entry => entry.recordId === draft.id).evaluation.status, 'verified');
  assert.equal((await f.yaml(reqPath)).status, 'implemented');
  const implementationSnapshot = await f.read(snapshot);

  // Change an actual evidence input after implementation. This harmless edit leaves the intended API/UI behavior intact.
  await fs.appendFile(f.at(card), '\n<!-- Profile label compatibility is exercised by the local fixture. -->\n');
  const stale = await readModel(f, 'display-stale', draft.id);
  const evaluation = stale.context.verification.entries.find(entry =>
    entry.claim.kind === 'node' && stale.context.nodes[entry.claim.index].id === draft.id).evaluation;
  assert.equal(evaluation.status, 'stale');
  assert.ok(evaluation.evidence.every(item => item.freshness === 'stale'));
  assert.equal((await f.yaml(reqPath)).status, 'implemented');
  assert.deepEqual(await f.read(snapshot), implementationSnapshot);

  const freshApp = await applicationTests(f, 'display-verified', true);
  const verified = { ...implemented, status: 'verified', evidence: [await claimEvidence(), { ...freshApp, result: 'partial' }] };
  const verificationPrep = await prep('display-verification');
  const afterVerification = syncProposal(verificationPrep);
  afterVerification.records.find(item => item.record.id === draft.id).record = verified;
  afterVerification.records.find(item => item.record.id === 'FEAT-PROFILE').record.evidence = [freshApp];
  await addLinks(afterVerification);
  afterVerification.reviews = reviews(verificationPrep, [card, notePath]);
  afterVerification.requirementChanges.push({ id: draft.id, decisions: [
    await decision(f, 'verification', implemented, verified,
      'Fixture review of fresh output and current source binds the DTO and UI behavior plus static SQL scope.'),
  ] });
  const verification = await transaction(f, 'sync', 'display-verification', afterVerification);
  assert.equal(verification.evidence.find(entry => entry.recordId === draft.id).evaluation.status, 'verified');
  assert.equal((await f.yaml(reqPath)).status, 'verified');
  assert.deepEqual(await f.read('database/schema.sql'), originalSchema);
  const final = await readModel(f, 'display-final-fresh-process', draft.id);
  const finalEvidence = final.context.verification.entries.find(entry =>
    entry.claim.kind === 'node' && final.context.nodes[entry.claim.index].id === draft.id).evaluation;
  assert.equal(finalEvidence.status, 'verified');
  assert.ok(finalEvidence.evidence.every(item => item.freshness === 'fresh'));
  assert.ok(final.impact.nodes.some(node => node.id === 'FILE:frontend/ProfileCard.vue'));
  assert.ok(final.impact.nodes.some(node => node.id === 'FILE:backend/ProfileDto.cs'));
  assert.equal(final.coverage.comparison.changes.find(change => change.path === card).kind, 'unchanged');
}

for (const name of ['backend', 'frontend', 'mixed']) {
  test('IP-18-C1 ' + name + ' Core install, Bootstrap, query, application evidence and Sync', { timeout: 240000 }, async t => {
    const f = await fixture(t, name);
    await install(f);
    await bootstrap(f);
    if (name === 'mixed') await displayName(f);
    else await simpleSync(f);
    await f.capture('final');
  });
}
