const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { parseDocument } = require('yaml');
const { parseArguments } = require('../dist/cli/arguments');
const { parseTransactionArguments } = require('../dist/cli/transaction-arguments');
const { WIRE_LIMIT } = require('../dist/cli/proposal-input');
const { parseYaml } = require('../dist/infrastructure/yaml');
const { createKnowledgeIndex } = require('../dist/knowledge/index');
const { requirementFingerprint } = require('../dist/knowledge/lifecycle');

const repo = path.resolve(__dirname, '..');
const cli = path.join(repo, 'dist/cli.js');
const templates = path.join(repo, 'templates');
const skillNames = ['project-bootstrap', 'project-develop', 'project-requirements', 'project-review', 'project-sync'];
const digestPattern = /^sha256:[0-9a-f]{64}$/;
const fingerprintCommand = ['requirement', 'fingerprint'];

async function yamlFixture(name) {
  return JSON.parse(JSON.stringify(parseYaml(await fs.readFile(path.join(__dirname, 'fixtures/valid', name + '.yaml'), 'utf8'))));
}

async function fixture(t) {
  const parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'ip14-')));
  t.after(() => fs.rm(parent, { recursive: true, force: true }));
  const cwd = path.join(parent, 'project');
  await fs.mkdir(cwd);
  return { parent, cwd };
}

function invoke(cwd, args, input, preload) {
  const result = spawnSync(process.execPath, [...(preload ? ['--require', preload] : []), cli, ...args], {
    cwd, input, encoding: 'utf8', env: { ...process.env, NODE_OPTIONS: '' },
    maxBuffer: 18 * 1024 * 1024, timeout: 60000,
  });
  assert.ifError(result.error);
  return result;
}

function envelope(result, error) {
  assert.equal(result.status, error ? 1 : 0, result.stderr + result.stdout.slice(0, 500));
  assert.equal(result.stderr, '');
  const body = JSON.parse(result.stdout);
  assert.equal(result.stdout, JSON.stringify(body) + '\n');
  assert.deepEqual(Object.keys(body), ['ok', 'data', 'warnings', 'errors']);
  assert.equal(body.ok, !error);
  if (error) {
    assert.equal(body.data, null);
    assert.equal(body.errors.length, 1);
    assert.equal(body.errors[0].code, error);
  } else {
    assert.deepEqual(body.errors, []);
  }
  return body;
}

function fingerprint(cwd, record, opts = {}) {
  const result = invoke(cwd, opts.args ?? [...fingerprintCommand, '--json'], JSON.stringify(record), opts.preload);
  const body = envelope(result);
  assert.deepEqual(body.warnings, []);
  assert.deepEqual(Object.keys(body.data), ['fingerprint']);
  assert.match(body.data.fingerprint, digestPattern);
  return body.data.fingerprint;
}

async function readTemplate(file) {
  const bytes = await fs.readFile(file);
  assert.ok(!bytes.subarray(0, 3).equals(Buffer.from([0xef, 0xbb, 0xbf])));
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  assert.ok(!text.includes('\r') && text.endsWith('\n'), file);
  assert.doesNotMatch(text, /[ \t]+$/m, file);
  return text;
}

async function skillText(name) {
  return readTemplate(path.join(templates, '.agents/skills', name, 'SKILL.md'));
}

test('template tree has exactly five inert, UTF-8 repository Skill templates', async () => {
  assert.deepEqual((await fs.readdir(templates)).sort(), ['.agents', '.codex', '.gitkeep', 'AGENTS.md']);
  assert.deepEqual(await fs.readdir(path.join(templates, '.agents')), ['skills']);
  const skills = path.join(templates, '.agents/skills');
  const folders = await fs.readdir(skills, { withFileTypes: true });
  assert.deepEqual(folders.map(entry => entry.name).sort(), skillNames);
  const descriptions = new Set();
  for (const entry of folders) {
    assert.ok(entry.isDirectory(), entry.name);
    const files = await fs.readdir(path.join(skills, entry.name), { withFileTypes: true });
    assert.deepEqual(files.map(file => file.name), ['SKILL.md']);
    assert.ok(files[0].isFile(), entry.name);
    const [, yaml, body] = (await skillText(entry.name)).match(/^---\n([\s\S]+?)\n---\n([\s\S]+)$/);
    const document = parseDocument(yaml, { uniqueKeys: true });
    assert.deepEqual(document.errors, []);
    assert.deepEqual(document.warnings, []);
    const meta = document.toJS();
    assert.deepEqual(Object.keys(meta).sort(), ['description', 'name']);
    assert.equal(meta.name, entry.name);
    assert.equal(typeof meta.description, 'string');
    assert.ok(meta.description.trim() && meta.description.length <= 1024);
    assert.ok(!descriptions.has(meta.description));
    descriptions.add(meta.description);
    assert.ok(body.trim() && body.trimEnd().split('\n').length <= 500);
    await assert.rejects(fs.lstat(path.join(repo, '.agents/skills', entry.name)), { code: 'ENOENT' });
  }
  await assert.rejects(fs.lstat(path.join(repo, 'AGENTS.md')), { code: 'ENOENT' });
});

test('templates retain shared workflow, evidence, and separate approval boundaries', async () => {
  const shared = await readTemplate(path.join(templates, 'AGENTS.md'));
  for (const required of ['.harness/semantic-contract.md', 'developer-authorized temporary file',
    'noninteractive stdin', 'UTF-8 without BOM', 'Preview releases its lease', 'actual diagnostics',
    'unknown denominators', 'independent graph origins', 'Never write directly']) {
    assert.ok(shared.includes(required), required);
  }
  const specific = {
    'project-bootstrap': ['Source stays read-only', 'requirementApprovals', 'projected and current coverage', 'synced:false'],
    'project-develop': ['only authorized application source', 'stop the affected work', 'Git stage, commit, push or deployment'],
    'project-requirements': ['Leave source and managed data read-only', 'actual lifecycle decision', 'separate whole-proposal preview'],
    'project-review': ['Leave source, managed data and lifecycle unchanged', 'only with explicit permission'],
    'project-sync': ['keep source read-only', 'path-specific Core proof', 'Rebuild the derived index only on explicit request',
      'only when the developer has confirmed quiescence'],
  };
  for (const name of skillNames) {
    const body = await skillText(name);
    assert.ok(shared.includes(name));
    for (const term of ['AGENTS.md', '.harness/semantic-contract.md', 'approvalFingerprint', 'explicit approval',
      'exit status', '`ok`', '`data`', '`warnings`', '`errors`', ...specific[name]]) {
      assert.ok(body.includes(term) || (term === 'explicit approval' && /explicit developer approval/.test(body)), name + ': ' + term);
    }
    assert.doesNotMatch(body, /\b(?:git (?:add|commit|push|reset)|npm install|codexagentharness (?:init|knowledge|approve|recover))\b/);
    if (name !== 'project-bootstrap' && name !== 'project-sync') {
      assert.doesNotMatch(body, /^codexagentharness (?:bootstrap|sync|index)\b/m);
    }
  }
});

function expandExamples(line) {
  const withOptional = line.match(/\[[^\]]+\]/g) ?? [];
  let variants = [line];
  for (const option of withOptional) variants = variants.flatMap(value => [
    value.replace(option, ''), value.replace(option, option.slice(1, -1)),
  ]);
  return variants.flatMap(value => value.trim().split(/\s+/).slice(1).reduce(
    (lists, token) => lists.flatMap(list => token.split('|').map(choice => [...list, choice])), [[]],
  ));
}

test('every template command example follows the executable CLI grammar', async t => {
  const { cwd } = await fixture(t);
  const files = [await readTemplate(path.join(templates, 'AGENTS.md')), ...await Promise.all(skillNames.map(skillText))];
  const values = {
    TARGET: ['REQ-EXAMPLE'], ID: ['fixture'], BRANCH: ['fixture'], PATH: ['tsconfig.json'],
    DIRECTORY: [cwd], REASON: ['Reviewed fixture'], DIGEST: ['sha256:' + 'a'.repeat(64)],
  };
  const commands = new Set();
  for (const file of files) {
    const lines = file.match(/^codexagentharness .+$/gm);
    assert.ok(lines?.length);
    for (const line of lines) {
      for (let args of expandExamples(line)) {
        args = args.flatMap(token => values[token] ?? [token]);
        const [command, subcommand] = args;
        commands.add(command);
        if (command === 'requirement') {
          assert.match(fingerprint(cwd, await yamlFixture('requirement'), { args }), digestPattern);
        } else if (['bootstrap', 'sync', 'index'].includes(command)) {
          if (subcommand === 'recover' && args.includes('finish')) {
            assert.equal(parseTransactionArguments(args), null);
            args = [...args, '--project-id', 'fixture'];
            assert.ok(parseTransactionArguments([...args, '--branch', 'fixture'])?.decision);
          }
          const parsed = parseTransactionArguments(args);
          assert.ok(parsed && typeof parsed === 'object', line);
          if (subcommand === 'apply') assert.equal(Boolean(parsed.approval), args.includes('--fingerprint'));
        } else {
          assert.ok(parseArguments(args).command, line);
          if (command === 'context' || command === 'impact') {
            for (const selector of [['--path', 'a.ts'], ['--symbol', 'work'],
              ['--symbol', 'work', '--in-file', 'a.ts'], ['--keyword', 'work']]) {
              assert.ok(parseArguments([command, ...selector, ...args.slice(2)]).command, line);
            }
          }
        }
      }
    }
  }
  assert.deepEqual([...commands].sort(), ['bootstrap', 'context', 'coverage', 'doctor', 'graph', 'impact',
    'index', 'requirement', 'status', 'sync', 'validate']);
  assert.equal(parseArguments(['knowledge', 'apply', '--json']).command, null);
  assert.equal(parseTransactionArguments(['sync', 'apply', '--status', 'pending', '--project-id', 'fixture']), 'approval-required');
  assert.equal(parseTransactionArguments(['sync', 'recover', '--mode', 'bootstrap', '--action', 'finish']), null);
});

test('requirement fingerprint matches Core and binds content, status and evidence', async t => {
  const { cwd } = await fixture(t);
  const draft = await yamlFixture('requirement');
  const reordered = Object.fromEntries(Object.entries(draft).reverse());
  const baseline = fingerprint(cwd, draft);
  assert.equal(baseline, requirementFingerprint(draft));
  assert.equal(fingerprint(cwd, reordered, { args: ['--json', ...fingerprintCommand] }), baseline);
  const approved = { ...draft, status: 'approved' };
  const variants = [approved, { ...draft, acceptance_criteria: ['Changed criterion'] }, { ...draft, evidence: [{
    kind: 'source_review', path: 'a.ts', hash: 'sha256:' + 'a'.repeat(64), result: 'partial', details: 'Fixture review.',
  }] }];
  for (const variant of variants) {
    const actual = fingerprint(cwd, variant);
    assert.equal(actual, requirementFingerprint(variant));
    assert.notEqual(actual, baseline);
  }
  const human = invoke(cwd, fingerprintCommand, JSON.stringify(draft));
  assert.equal(human.status, 0);
  assert.equal(human.stdout, baseline + '\n');
  assert.equal(human.stderr, '');
});

test('requirement fingerprint rejects extra or misplaced flags before touching stdin', async t => {
  const { cwd, parent } = await fixture(t);
  const preload = path.join(parent, 'no-stdin.cjs');
  await fs.writeFile(preload, "Object.defineProperty(process,'stdin',{get(){ process.exit(71); }});");
  for (const args of [
    ['requirement', '--json', 'fingerprint'], ['--json', ...fingerprintCommand, '--json'],
    [...fingerprintCommand, '--json', '--json'], [...fingerprintCommand, '--json', '--root', '.'],
    [...fingerprintCommand, '--json', '--file', 'requirement.json'], [...fingerprintCommand, '--json', 'input.json'],
    [...fingerprintCommand, '--json', '--project-id', 'fixture'], [...fingerprintCommand, '--json', '--help'],
    ['requirement', '--json'], ['requirement', 'approve', '--json'],
  ]) {
    const result = invoke(cwd, args, undefined, preload);
    assert.equal(result.status, 1, JSON.stringify(args));
    assert.deepEqual(envelope(result, 'INVALID_ARGUMENTS').warnings, []);
  }
  const help = envelope(invoke(cwd, ['--help', '--json'], undefined, preload));
  assert.match(help.data.text, /requirement fingerprint \[--json\]/);
  assert.ok(envelope(invoke(cwd, ['--json', '--version'], undefined, preload)).data.text);
});

test('requirement fingerprint sanitizes invalid JSON, encoding and invalid record failures', async t => {
  const { cwd } = await fixture(t);
  const args = [...fingerprintCommand, '--json'];
  const privateValue = 'PRIVATE_FIXTURE_MARKER';
  const draft = await yamlFixture('requirement');
  for (const [input, code] of [
    ['', 'INVALID_PROPOSAL'],
    ['{"title":"' + privateValue + '"', 'INVALID_PROPOSAL'],
    ['{"x":0,"\\u0078":1}', 'INVALID_PROPOSAL'],
    ['{} {}', 'INVALID_PROPOSAL'],
    [Buffer.from([0xc3, 0x28]), 'INVALID_PROPOSAL'],
    [Buffer.from([0xef, 0xbb, 0xbf, 0x7b, 0x7d]), 'INVALID_PROPOSAL'],
    ['[]', 'INVALID_CONTRACT'],
    ['null', 'INVALID_CONTRACT'],
    [JSON.stringify({ ...draft, status: privateValue }), 'INVALID_CONTRACT'],
    [JSON.stringify(await yamlFixture('project')), 'INVALID_CONTRACT'],
    [JSON.stringify({ ...draft, schema_version: 2 }), 'UNSUPPORTED_SCHEMA_VERSION'],
  ]) {
    const result = invoke(cwd, args, input);
    assert.deepEqual(envelope(result, code).warnings, []);
    assert.ok(!result.stdout.includes(privateValue) && !result.stdout.includes(cwd));
  }
  const human = invoke(cwd, fingerprintCommand, JSON.stringify({ ...draft, status: privateValue }));
  assert.equal(human.status, 1);
  assert.equal(human.stdout, '');
  assert.match(human.stderr, /^INVALID_CONTRACT:/);
  assert.ok(!human.stderr.includes(privateValue));
});

test('requirement fingerprint honors inherited wire, structure and persistence ceilings', async t => {
  const { cwd } = await fixture(t);
  const args = [...fingerprintCommand, '--json'];
  const draft = await yamlFixture('requirement');
  const raw = Buffer.from(JSON.stringify(draft));
  const wire = Buffer.alloc(WIRE_LIMIT + 1, 0x20);
  raw.copy(wire);
  assert.equal(envelope(invoke(cwd, args, wire.subarray(0, WIRE_LIMIT))).data.fingerprint, requirementFingerprint(draft));
  envelope(invoke(cwd, args, wire), 'PROPOSAL_WIRE_LIMIT');
  envelope(invoke(cwd, args, '['.repeat(68) + '0' + ']'.repeat(68)), 'PROPOSAL_STRUCTURE_LIMIT');
  envelope(invoke(cwd, args, '[' + '0,'.repeat(250000) + '0]'), 'PROPOSAL_STRUCTURE_LIMIT');
  envelope(invoke(cwd, args, JSON.stringify({ ...draft, description: 'a'.repeat(1024 * 1024) })), 'YAML_LIMIT');
});

test('requirement fingerprint handles TTY refusal and cooperative stdin interrupts', async t => {
  const { cwd, parent } = await fixture(t);
  const args = [...fingerprintCommand, '--json'];
  const preload = path.join(parent, 'stdin.cjs');
  await fs.writeFile(preload, "Object.defineProperty(process.stdin,'isTTY',{value:true});");
  envelope(invoke(cwd, args, undefined, preload), 'PROPOSAL_TTY');
  for (const signal of ['SIGINT', 'SIGTERM']) {
    await fs.writeFile(preload, `
      const { PassThrough } = require('node:stream');
      const stdin = new PassThrough();
      Object.defineProperty(process, 'stdin', { value: stdin });
      setImmediate(() => { stdin.write(Buffer.from('{')); process.emit('${signal}'); });
    `);
    envelope(invoke(cwd, args, undefined, preload), 'INTERRUPTED');
  }
});

test('requirement fingerprint leaves the target untouched and never consults project paths', async t => {
  const { cwd, parent } = await fixture(t);
  await fs.writeFile(path.join(cwd, 'harness.yaml'), 'unreadable as config');
  await fs.mkdir(path.join(cwd, '.harness'));
  await fs.writeFile(path.join(cwd, '.harness/sync-state.lock.yaml'), 'opaque lock');
  const before = await tree(cwd);
  const preload = path.join(parent, 'guard.cjs');
  await fs.writeFile(preload, `
    const path = require('node:path');
    const root = process.cwd();
    process.cwd = () => process.exit(72);
    for (const fs of [require('node:fs'), require('node:fs/promises')]) {
      for (const key of ['readFile', 'readFileSync', 'open', 'openSync', 'stat', 'statSync',
        'lstat', 'lstatSync', 'readdir', 'readdirSync', 'realpath', 'realpathSync', 'access', 'accessSync',
        'mkdir', 'mkdirSync', 'writeFile', 'writeFileSync', 'link', 'linkSync', 'unlink', 'unlinkSync']) {
        if (typeof fs[key] !== 'function') continue;
        const original = fs[key];
        fs[key] = Object.assign(function (file, ...args) {
          if (typeof file === 'string') {
            const resolved = path.isAbsolute(file) ? file : path.resolve(root, file);
            if (resolved === root || resolved.startsWith(root + path.sep)) process.exit(73);
          }
          return original.call(this, file, ...args);
        }, original);
      }
    }
  `);
  assert.match(fingerprint(cwd, await yamlFixture('requirement'), { preload }), digestPattern);
  assert.deepEqual(await tree(cwd), before);
});

async function tree(root) {
  const result = {};
  async function visit(relative) {
    for (const entry of await fs.readdir(path.join(root, relative), { withFileTypes: true })) {
      const name = path.join(relative, entry.name);
      result[name] = entry.isDirectory() ? null : await fs.readFile(path.join(root, name));
      if (entry.isDirectory()) await visit(name);
    }
  }
  await visit('');
  return result;
}

test('digest to draft approval to bootstrap preview and explicitly authorized fixture Apply', async t => {
  const { cwd, parent } = await fixture(t);
  await fs.writeFile(path.join(cwd, 'harness.yaml'), 'schema_version: 1\nsource: {include: ["*.ts"]}\n');
  await fs.writeFile(path.join(cwd, 'a.ts'), 'export function work() { return 1; }\n');
  await fs.writeFile(path.join(cwd, 'tsconfig.json'), '{"compilerOptions":{"moduleResolution":"node"}}\n');
  const before = await tree(cwd);
  const draft = await yamlFixture('requirement');
  const proposed = { ...draft, status: 'approved' };
  const decision = { kind: 'approval', previous: fingerprint(cwd, draft), proposed: fingerprint(cwd, proposed),
    reason: 'Fixture developer explicitly approved the exact draft criteria.' };
  const context = ['--project-id', 'ip14-fixture', '--branch', 'fixture', '--config-path', 'tsconfig.json', '--root', cwd, '--json'];
  const proposal = {
    records: [
      { path: 'project-knowledge/global.yaml', record: await yamlFixture('project') },
      { path: 'project-knowledge/requirements/example.yaml', record: proposed },
    ],
    semanticGraph: { schema_version: 1, edges: [] }, reviews: [], requirementApprovals: [{ draft, decisions: [decision] }],
  };
  const run = (command, input, error) => envelope(invoke(cwd, [...command, ...context], input), error).data;
  assert.equal(run(['bootstrap', 'prepare']).lockHeld, false);
  const preview = ['bootstrap', 'apply', '--preview'];
  for (const requirementApprovals of [[], [{ draft, decisions: [{ ...decision, previous: decision.proposed }] }]]) {
    run(preview, JSON.stringify({ ...proposal, requirementApprovals }), 'INVALID_CONTRACT');
  }
  const proposalFile = path.join(parent, 'proposal.json');
  await fs.writeFile(proposalFile, JSON.stringify(proposal));
  const input = await fs.readFile(proposalFile);
  const receipt = run(preview, input);
  assert.equal(receipt.lockHeld, false);
  assert.equal(receipt.baselineAccepted, false);
  assert.equal(receipt.requestedStatus, 'pending');
  assert.deepEqual(receipt.candidate.requirementApprovals, [{ id: draft.id, decisions: [decision] }]);
  const digests = [receipt.approvalFingerprint, receipt.coreFingerprint, receipt.proposalSha256, decision.previous, decision.proposed];
  for (const digest of digests) assert.match(digest, digestPattern);
  assert.equal(new Set(digests).size, digests.length);
  const apply = ['bootstrap', 'apply'];
  const approval = digest => ['--fingerprint', digest, '--reason', 'Fixture developer approved this exact transaction.'];
  run(apply, input, 'APPROVAL_REQUIRED');
  run([...apply, ...approval(receipt.coreFingerprint)], input, 'APPROVAL_MISMATCH');
  run([...apply, ...approval(receipt.approvalFingerprint)], Buffer.concat([input, Buffer.from('\n')]), 'APPROVAL_MISMATCH');
  assert.deepEqual(await tree(cwd), before);
  const probe = path.join(parent, 'hardlink-probe');
  try { await fs.link(proposalFile, probe); }
  catch (error) {
    if (!['EPERM', 'ENOSYS', 'ENOTSUP', 'EOPNOTSUPP', 'EXDEV'].includes(error.code)) throw error;
    t.diagnostic('Prepare, preview and refusal verified. Fixture publication unavailable: ' + error.code);
    return t.skip('Same-device hardlink creation unavailable: ' + error.code);
  }
  const actual = run([...apply, ...approval(receipt.approvalFingerprint)], input);
  assert.equal(actual.baselineAccepted, true);
  assert.equal(actual.synced, false);
  assert.equal(actual.approvalFingerprint, receipt.approvalFingerprint);
  const persisted = parseYaml(await fs.readFile(path.join(cwd, 'project-knowledge/requirements/example.yaml'), 'utf8'));
  assert.equal(requirementFingerprint(persisted), decision.proposed);
  const after = await tree(cwd);
  for (const [file, bytes] of Object.entries(before)) assert.deepEqual(after[file], bytes);
});

test('R01 distinguishes the root Harness configuration from an optional analyzer configuration', async () => {
  const instructions = [await readTemplate(path.join(templates, 'AGENTS.md')), await skillText('project-bootstrap')];
  for (const text of instructions) {
    assert.match(text, /`harness\.yaml` is the project configuration at the selected root, loaded by Core/);
    assert.match(text, /`--config-path` selects an explicitly authorized analyzer configuration/);
    assert.match(text, /canonical project-relative path ending in exactly `tsconfig\.json` or `jsconfig\.json`/);
    assert.match(text, /Omit `--config-path` if no analyzer configuration is explicitly selected/);
  }

  const prepare = ['bootstrap', 'prepare', '--project-id', 'fixture', '--root', '.', '--json'];
  for (const configPath of [undefined, 'tsconfig.json', 'packages/app/jsconfig.json']) {
    const args = configPath === undefined ? prepare : [...prepare, '--config-path', configPath];
    const parsed = parseTransactionArguments(args);
    assert.equal(parsed?.kind, 'prepare');
    assert.equal(parsed.mode, 'bootstrap');
    assert.equal(parsed.configPath, configPath);
    assert.equal(parsed.context.project_id, 'fixture');
    assert.equal(parsed.context.branch, null);
  }
  assert.equal(parseTransactionArguments([...prepare, '--config-path', 'harness.yaml']), null);
});

test('R01 documents JSON proposals with canonical YAML destinations for all Knowledge kinds', async () => {
  const shared = await readTemplate(path.join(templates, 'AGENTS.md'));
  const bootstrap = await skillText('project-bootstrap');
  for (const text of [shared, bootstrap]) {
    assert.ok(text.includes('`project-knowledge/global.yaml`'));
    assert.ok(text.includes('`project-knowledge/features/work.yaml`'));
    assert.match(text, /JSON is the wire format[^\n]*lowercase `\.yaml`/);
  }

  const documented = [...shared.matchAll(/^\| `([a-z_]+)` \| `(project-knowledge\/[^ `]+\/)` \|$/gm)];
  assert.equal(documented.length, 11);
  assert.equal(new Set(documented.map(([, kind]) => kind)).size, 11);
  const destinations = await Promise.all(documented.map(async ([, kind, parent]) => {
    const record = await yamlFixture(kind);
    assert.equal(record.type, kind);
    return { path: parent + (kind === 'feature' ? 'work.yaml' : 'example.yaml'), record };
  }));
  const project = { path: 'project-knowledge/global.yaml', record: await yamlFixture('project') };
  const index = createKnowledgeIndex([project, ...destinations]);
  assert.equal(index.all().length, 12);
  assert.equal(index.get(project.record.id).path, project.path);
  const feature = index.byType('feature')[0];
  assert.equal(feature.path, 'project-knowledge/features/work.yaml');
  for (const [destination, record] of [
    ['project.json', project.record],
    ['features/work.json', feature.record],
    ['project-knowledge/requirements/work.yaml', feature.record],
  ]) {
    assert.throws(() => createKnowledgeIndex([{ path: destination, record }]), { code: 'INVALID_CONTRACT' });
  }
});
