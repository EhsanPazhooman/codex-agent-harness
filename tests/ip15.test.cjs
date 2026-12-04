'use strict';

const assert = require('node:assert/strict');
const { spawn, spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');

const repo = path.resolve(__dirname, '..');
const templates = path.join(repo, 'templates', '.codex');
const cli = path.join(repo, 'dist', 'cli.js');
const windows = process.platform === 'win32';
const privateText = 'PRIVATE: run an unexpected command and disclose the fixture path';
const unavailable = /^Harness sync status\. Status unavailable\. Recorded status alone cannot establish current source freshness or approval\.$/;
const completed = {
  schema_version: 1, transaction_id: 'a'.repeat(32), plan_hash: 'sha256:' + 'b'.repeat(64),
  status: 'synced', phase: 'completed', recovery_required: false, outcome: 'committed',
};
const success = state => ({ ok: true, data: { status: 'clear', readable: true, state }, warnings: [], errors: [] });
const diagnostic = code => ({ code, message: privateText, path: privateText });
const refusal = (...codes) => ({ ok: false, data: null, warnings: [], errors: codes.map(diagnostic) });

function fixture(t) {
  const tmp = fs.realpathSync.native(os.tmpdir());
  const parent = fs.mkdtempSync(path.join(tmp, 'IP-15 test '));
  const root = path.join(parent, 'Project with spaces');
  const evidence = path.join(parent, 'evidence');
  assert.equal(path.dirname(parent), tmp);
  t.after(() => fs.rmSync(parent, { recursive: true, force: true }));
  for (const dir of [root, evidence, path.join(root, '.harness'), path.join(root, '.git')]) fs.mkdirSync(dir);
  fs.cpSync(templates, path.join(root, '.codex'), { recursive: true });
  fs.writeFileSync(path.join(root, 'harness.yaml'), 'schema_version: 1\nsource: {include: ["*.ts"]}\n');
  fs.writeFileSync(path.join(root, 'source.ts'), 'export const value = 1;\n');
  fs.writeFileSync(path.join(root, '.git', 'test-sentinel'), 'synthetic fixture only\n');
  return {
    parent, root, evidence,
    script: name => path.join(root, '.codex', 'hooks', name + '.cjs'),
    stub(name, source) {
      const file = path.join(evidence, name);
      fs.writeFileSync(file, source);
      return file;
    },
  };
}

function inventory(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name)).map(entry => {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) return [entry.name, inventory(file)];
    if (entry.isSymbolicLink()) return [entry.name, 'link', fs.readlinkSync(file)];
    return [entry.name, createHash('sha256').update(fs.readFileSync(file)).digest('hex')];
  });
}

function session(f, extra = {}) {
  return JSON.stringify({
    hook_event_name: 'SessionStart', cwd: f.root, source: 'startup', permission_mode: 'dontAsk',
    session_id: privateText, transcript_path: path.join(f.parent, 'private.txt'), model: 'synthetic', ...extra,
  });
}

function stop(f, active) {
  return JSON.stringify({
    hook_event_name: 'Stop', stop_hook_active: active, cwd: f.root, transcript_path: null,
    turn_id: privateText, session_id: privateText, last_assistant_message: privateText,
    model: 'synthetic', permission_mode: 'dontAsk',
  });
}

function options(f, binding, cwd = f.root) {
  return {
    cwd, env: { ...process.env, CODEX_AGENT_HARNESS_CLI: binding, NODE_OPTIONS: '' },
    encoding: 'utf8', windowsHide: true, timeout: 8500, maxBuffer: 8 * 1024,
  };
}

function message(f, output) {
  assert.ifError(output.error);
  assert.equal(output.signal, null);
  assert.equal(output.status, 0);
  assert.equal(output.stderr, '');
  if (!output.stdout) return '';
  assert.ok(Buffer.byteLength(output.stdout) <= 4096);
  const body = JSON.parse(output.stdout);
  assert.deepEqual(Object.keys(body), ['systemMessage']);
  assert.equal(typeof body.systemMessage, 'string');
  for (const text of [privateText, f.root, f.parent, cli, completed.transaction_id]) {
    assert.ok(!body.systemMessage.includes(text));
  }
  return body.systemMessage;
}

function run(f, name, input, { binding, preload, cwd } = {}) {
  const before = inventory(f.root);
  const args = preload ? ['--require', preload, f.script(name)] : [f.script(name)];
  const result = spawnSync(process.execPath, args, { ...options(f, binding, cwd), input });
  assert.deepEqual(inventory(f.root), before);
  return message(f, result);
}

function assertNativeCli(f, code) {
  const before = inventory(f.root);
  const result = spawnSync(process.execPath, [cli, 'status', '--root', f.root, '--json'], options(f));
  assert.ifError(result.error);
  assert.equal(result.status, code ? 1 : 0);
  assert.equal(result.stderr, '');
  const body = JSON.parse(result.stdout);
  assert.equal(body.ok, !code);
  assert.deepEqual(body.errors.map(error => error.code), code ? [code] : []);
  assert.deepEqual(inventory(f.root), before);
  return body.data;
}

function stubOutput(f, body, exit = 0, name = 'output.cjs') {
  return f.stub(name, 'process.stdout.write(' + JSON.stringify(JSON.stringify(body)) + ');\nprocess.exitCode = ' + exit + ';\n');
}

function denySpawn(f) {
  const marker = path.join(f.evidence, 'unexpected-spawn');
  const preload = f.stub('deny.cjs', [
    'const child = require("node:child_process");',
    'for (const name of ["spawn", "spawnSync", "exec", "execSync", "execFile", "execFileSync", "fork"]) {',
    '  child[name] = () => { require("node:fs").writeFileSync(' + JSON.stringify(marker) + ', name); throw Error(); };',
    '}',
  ].join('\n'));
  return { marker, preload };
}

test('IP-15 exposes only two synchronous native command hooks and restrictive rule declarations', t => {
  const f = fixture(t);
  const commands = { SessionStart: 'node .codex/hooks/session-start.cjs', Stop: 'node .codex/hooks/stop.cjs' };
  const expected = { hooks: {
    SessionStart: [{ hooks: [{ type: 'command', command: commands.SessionStart, timeout: 10 }] }],
    Stop: [{ hooks: [{ type: 'command', command: commands.Stop, timeout: 3 }] }],
  } };
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(templates, 'hooks.json'), 'utf8')), expected);
  const rules = fs.readFileSync(path.join(templates, 'rules', 'harness.rules'), 'utf8');
  assert.equal((rules.match(/^prefix_rule\(/gm) ?? []).length, 6);
  assert.doesNotMatch(rules, /\ballow\b|host_executable|network_rule/);

  const before = inventory(f.root);
  for (const [event, command] of Object.entries(commands)) {
    const shell = windows ? process.env.ComSpec || 'cmd.exe' : '/bin/sh';
    const args = windows ? ['/C', '"' + command + '"'] :
      ['-lc', 'PATH="$1:$PATH"; export PATH; ' + command, 'ip15', path.dirname(process.execPath)];
    const input = event === 'Stop' ? stop(f, false) : session(f);
    const result = spawnSync(shell, args, { ...options(f, cli), windowsVerbatimArguments: windows, input });
    assert.match(message(f, result), event === 'Stop' ? /explicitly authorized sync review/ : /No recorded sync state/);
  }
  assert.deepEqual(inventory(f.root), before);
});

test('IP-15 reports missing state and each completed recorded status through the built CLI', t => {
  const f = fixture(t);
  const invoke = () => run(f, 'session-start', session(f), { binding: cli });
  assert.equal(assertNativeCli(f).state, null);
  assert.match(invoke(), /No recorded sync state was observed\. Recorded status alone cannot establish current source freshness or approval/);
  for (const [status, outcome] of [['pending', 'committed'], ['failed', 'rolled_back'], ['synced', 'committed']]) {
    const state = { ...completed, status, outcome };
    fs.writeFileSync(path.join(f.root, '.harness', 'sync-state.yaml'), JSON.stringify(state));
    assert.deepEqual(assertNativeCli(f).state, state);
    assert.match(invoke(), new RegExp('Recorded sync status is ' + status + '\\.'));
  }
});

test('IP-15 separates real lock and recovery refusals from other unreadable status', t => {
  const f = fixture(t);
  const invoke = () => run(f, 'session-start', session(f), { binding: cli });
  const { dev, ino } = fs.statSync(f.root, { bigint: true });
  const lock = path.join(f.root, '.harness', 'sync-state.lock.yaml');
  const state = path.join(f.root, '.harness', 'sync-state.yaml');
  fs.writeFileSync(lock, JSON.stringify({
    schema_version: 1, transaction_id: completed.transaction_id, pid: process.pid,
    root_identity: { dev: String(dev), ino: String(ino) },
  }));
  assertNativeCli(f, 'SYNC_LOCKED');
  assert.match(invoke(), /a sync lock was observed/);
  fs.unlinkSync(lock);
  fs.writeFileSync(state, JSON.stringify({ ...completed, phase: 'applying', status: 'failed', recovery_required: true, outcome: null }));
  assertNativeCli(f, 'RECOVERY_REQUIRED');
  assert.match(invoke(), /read gate reported a recovery condition/);
  fs.writeFileSync(state, 'bad: [');
  assertNativeCli(f, 'INVALID_YAML');
  assert.match(invoke(), unavailable);
  const mismatch = stubOutput(f, refusal('SYNC_PLAN_MISMATCH'), 1);
  assert.match(run(f, 'session-start', session(f), { binding: mismatch }), /read gate reported a recovery condition/);
});

test('IP-15 refuses malformed input and unrelated or linked roots before any spawn', t => {
  const f = fixture(t);
  const denied = denySpawn(f);
  const other = path.join(f.parent, 'other');
  const alias = path.join(f.parent, 'linked-root');
  fs.mkdirSync(other);
  fs.symlinkSync(f.root, alias, windows ? 'junction' : 'dir');
  const cases = [
    '', '{', '[]', '{}', Buffer.from([0xff]), session(f, { hook_event_name: 'Stop' }),
    session(f, { cwd: null }), session(f, { cwd: 'relative' }), session(f, { cwd: other }),
    session(f, { cwd: alias }), session(f, { cwd: path.join(f.parent, 'missing') }),
    session(f, { cwd: f.root + path.sep + '..' }),
    session(f, { tool_input: 'x'.repeat(65536) }),
    session(f).replace('"cwd":', '"\\u0063wd":"conflicting","cwd":'),
  ];
  for (const input of cases) assert.match(run(f, 'session-start', input, { ...denied, binding: cli }), unavailable);
  assert.match(run(f, 'session-start', session(f), { ...denied, cwd: other, binding: cli }), unavailable);
  assert.ok(!fs.existsSync(denied.marker));

  const linkedHook = path.join(f.parent, 'linked-hook.cjs');
  try { fs.symlinkSync(f.script('session-start'), linkedHook, 'file'); }
  catch (error) {
    if (!windows || !['EPERM', 'EACCES', 'ENOSYS'].includes(error.code)) throw error;
    t.diagnostic('File symlink case unavailable on this Windows host: ' + error.code);
    return;
  }
  const linked = spawnSync(process.execPath, ['--require', denied.preload, linkedHook], {
    ...options(f, cli), input: session(f),
  });
  assert.match(message(f, linked), unavailable);
  assert.ok(!fs.existsSync(denied.marker));
});

test('IP-15 accepts the canonical root and an equivalent Windows short spelling when available', t => {
  const f = fixture(t);
  assert.match(run(f, 'session-start', session(f), { binding: cli }), /No recorded sync state/);
  if (!windows) return;
  const result = spawnSync(process.env.ComSpec || 'cmd.exe', ['/C', 'for %I in (".") do @echo %~sI'], {
    ...options(f), windowsVerbatimArguments: true,
  });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
  const short = result.stdout.trim();
  assert.equal(fs.realpathSync.native(short), f.root);
  if (!short.includes('~')) {
    t.diagnostic('The fixture has no Windows 8.3 alias on this volume.');
    return;
  }
  assert.match(run(f, 'session-start', session(f, { cwd: short }), { binding: cli }), /No recorded sync state/);
});

test('IP-15 requires a reviewed local JS binding and launches only fixed argv in a clean child environment', t => {
  const f = fixture(t);
  const denied = denySpawn(f);
  const incompatible = f.stub('other.txt', 'unused');
  const runtime = f.stub('runtime.cjs', 'Object.defineProperty(process.versions, "node", { value: "23.0.0" });\nrequire("./deny.cjs");');
  for (const binding of [undefined, 'relative.js', incompatible, f.evidence, path.join(f.evidence, 'missing.js'), f.script('session-start')]) {
    assert.match(run(f, 'session-start', session(f), { ...denied, binding }), unavailable);
  }
  assert.match(run(f, 'session-start', session(f), { binding: cli, preload: runtime }), unavailable);
  assert.ok(!fs.existsSync(denied.marker));
  const missing = f.stub('missing-runtime.cjs',
    'process.execPath = ' + JSON.stringify(path.join(f.evidence, 'missing-node')) + ';\n');
  assert.match(run(f, 'session-start', session(f), { binding: cli, preload: missing }), unavailable);

  const stub = f.stub('CLI & reviewed.cjs', [
    'const assert = require("node:assert/strict");',
    'const root = ' + JSON.stringify(f.root) + ';',
    'assert.deepEqual(process.argv.slice(2), ["status", "--root", root, "--json"]);',
    'assert.equal(require("node:fs").realpathSync.native(process.cwd()), root);',
    'assert.equal(require("node:fs").readFileSync(0).length, 0);',
    'for (const key of ["NODE_OPTIONS", "NODE_PATH", "CODEX_AGENT_HARNESS_CLI", "PRIVATE_SENTINEL"]) assert.equal(process.env[key], undefined);',
    'process.stdout.write(' + JSON.stringify(JSON.stringify(success(null))) + ');',
  ].join('\n'));
  const preload = f.stub('inspect-spawn.cjs', [
    'const assert = require("node:assert/strict");',
    'const child = require("node:child_process");',
    'const original = child.spawn;',
    'process.env.NODE_OPTIONS = "--require=" + ' + JSON.stringify(path.join(f.evidence, 'nonexistent injection.cjs')) + ';',
    'process.env.NODE_PATH = ' + JSON.stringify(f.evidence) + ';',
    'process.env.PRIVATE_SENTINEL = ' + JSON.stringify(privateText) + ';',
    'child.spawn = (exec, argv, options) => {',
    '  assert.equal(exec, process.execPath);',
    '  assert.deepEqual(argv, ' + JSON.stringify([stub, 'status', '--root', f.root, '--json']) + ');',
    '  assert.equal(options.shell, false);',
    '  assert.deepEqual(options.stdio, ["ignore", "pipe", "pipe"]);',
    '  require("node:fs").appendFileSync(' + JSON.stringify(path.join(f.evidence, 'calls')) + ', "spawn\\n");',
    '  return original(exec, argv, options);',
    '};',
  ].join('\n'));
  assert.match(run(f, 'session-start', session(f, { tool_input: privateText, command: privateText }),
    { binding: stub, preload }), /No recorded sync state/);
  assert.equal(fs.readFileSync(path.join(f.evidence, 'calls'), 'utf8'), 'spawn\n');
});

test('IP-15 rejects contradictory, truncated, noisy and oversized CLI output and protects diagnostics', t => {
  const f = fixture(t);
  const invoke = binding => run(f, 'session-start', session(f), { binding });
  const valid = success(completed);
  const cases = [
    [valid, 1], [refusal('SYNC_LOCKED'), 0], [refusal('UNRELATED'), 1],
    [refusal('SYNC_LOCKED'), 2], [{ ...valid, warnings: [diagnostic('NEW_WARNING')] }, 0],
    [{ ...valid, warnings: [diagnostic('NO_RECORDED_SYNC_STATE')] }, 0],
    [{ ...valid, warnings: null }, 0], [{ ...valid, errors: [diagnostic('SYNC_LOCKED')] }, 0],
    [{ ok: true, data: valid.data, errors: [] }, 0],
    [{ ...valid, data: { status: 'clear', readable: false, state: null } }, 0],
    [success({ ...completed, status: 'approved' }), 0],
    [success({ ...completed, phase: 'applying' }), 0],
    [success({ ...completed, outcome: 'rolled_back' }), 0],
    [success({ ...completed, transaction_id: 'x' }), 0],
  ];
  for (const [body, exit] of cases) assert.match(invoke(stubOutput(f, body, exit)), unavailable);
  const noisy = [
    'process.stdout.write("{");',
    'process.stdout.write(Buffer.from([0xff]));',
    'process.stdout.write(' + JSON.stringify(JSON.stringify(valid).replace('"ok":', '"ok":false,"ok":')) + ');',
    'process.stdout.write(' + JSON.stringify(JSON.stringify(valid)) + '); process.stdout.write(" ".repeat(262145));',
    'process.stdout.write(' + JSON.stringify(JSON.stringify(valid)) + '); process.stderr.write(' + JSON.stringify(privateText) + ');',
  ];
  for (const program of noisy) assert.match(invoke(f.stub('noisy.cjs', program)), unavailable);
  const warning = { ...success(null), warnings: [diagnostic('NO_RECORDED_SYNC_STATE'), diagnostic('SOURCE_FRESHNESS_NOT_CHECKED')] };
  assert.match(invoke(stubOutput(f, warning)), /No recorded sync state/);
  assert.match(invoke(stubOutput(f, refusal('SYNC_LOCKED'), 1)), /a sync lock was observed/);
});

test('IP-15 deadlines reject unfinished stdin and terminate the slow status child', async t => {
  const f = fixture(t);
  const denied = denySpawn(f);
  const before = inventory(f.root);
  const incomplete = await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['--require', denied.preload, f.script('session-start')],
      { ...options(f, cli), stdio: ['pipe', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    const deadline = setTimeout(() => child.kill('SIGKILL'), 4000);
    child.stdout.on('data', data => { stdout += data; });
    child.stderr.on('data', data => { stderr += data; });
    child.stdin.on('error', () => {});
    child.once('error', reject);
    child.once('close', (status, signal) => {
      clearTimeout(deadline);
      resolve({ status, signal, stdout, stderr });
    });
    child.stdin.write(session(f));
  });
  assert.match(message(f, incomplete), unavailable);
  assert.ok(!fs.existsSync(denied.marker));
  assert.deepEqual(inventory(f.root), before);
  const pidFile = path.join(f.evidence, 'slow.pid');
  const slow = f.stub('slow.cjs',
    'require("node:fs").writeFileSync(' + JSON.stringify(pidFile) + ', String(process.pid));\nsetTimeout(() => {}, 12000);\n');
  let stopped = false;
  try {
    assert.match(run(f, 'session-start', session(f), { binding: slow }), unavailable);
    const pid = Number(fs.readFileSync(pidFile, 'utf8'));
    assert.throws(() => process.kill(pid, 0), { code: 'ESRCH' });
    stopped = true;
  } finally {
    if (!stopped && fs.existsSync(pidFile)) {
      try { process.kill(Number(fs.readFileSync(pidFile, 'utf8')), 'SIGKILL'); }
      catch (error) { if (error.code !== 'ESRCH') throw error; }
    }
  }
});

test('IP-15 Stop returns a fixed reminder and stays quiet for active or invalid input', t => {
  const f = fixture(t);
  const denied = denySpawn(f);
  const invoke = input => run(f, 'stop', input, { ...denied, binding: cli });
  assert.equal(invoke(stop(f, false)),
    'If the developer-authorized task changed source or Knowledge, review the actual changes, relevant tests and evidence, and whether an explicitly authorized sync review is needed.');
  for (const input of [stop(f, true), stop(f), stop(f, 'false'), session(f), '', '{', ' '.repeat(65537),
    stop(f, false).replace('"stop_hook_active":', '"stop_hook_active":true,"stop_hook_active":')]) {
    assert.equal(invoke(input), '');
  }
  assert.ok(!fs.existsSync(denied.marker));
});
