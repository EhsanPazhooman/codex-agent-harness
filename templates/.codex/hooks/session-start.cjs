'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { advisory, object, parseJson, readEvent } = require('./io.cjs');

const WINDOWS = process.platform === 'win32';
const CLI_TIMEOUT = 5000;
const CAPTURE_BYTES = 256 * 1024;
const UNAVAILABLE = 'Status unavailable.';
const REMINDER = ' Recorded status alone cannot establish current source freshness or approval.';

function localPath(value) {
  if (typeof value !== 'string' || /[\x00-\x1f]/.test(value)) return null;
  if (WINDOWS && value.startsWith('\\\\?\\')) value = value.slice(4);
  if (WINDOWS && !/^[a-z]:[\\/]/i.test(value)) return null;
  if (!path.isAbsolute(value)) return null;
  const { root } = path.parse(value);
  const separator = WINDOWS ? /[\\/]/ : /\//;
  const parts = value.slice(root.length).split(separator);
  if (parts.at(-1) === '') parts.pop();
  if (parts.some(part => !part || part === '.' || part === '..' || (WINDOWS &&
      (/[. ]$|[<>:"|?*]/.test(part) || /^(con|prn|aux|nul|conin\$|conout\$|com[1-9¹²³]|lpt[1-9¹²³])(?:\s*\.|$)/i.test(part))))) return null;
  return { root: WINDOWS ? root[0].toUpperCase() + ':\\' : root, parts };
}

function plausibleName(input, canonical) {
  if (input === canonical) return true;
  if (!WINDOWS) return false;
  if (input.toLowerCase() === canonical.toLowerCase()) return true;
  const [stem, extension, ...extra] = input.split('.');
  return /^.+~[0-9]+$/.test(stem) && stem.length <= 8 &&
    (extension === undefined || extension.length <= 3) && extra.length === 0;
}

function checkedEntry(entry, directory) {
  const stat = fs.lstatSync(entry, { bigint: true });
  if (stat.isSymbolicLink() || !(directory ? stat.isDirectory() : stat.isFile())) throw new Error('Unsafe entry');
  return stat;
}

function checkedPath(value, directory) {
  const parsed = localPath(value);
  if (!parsed || (!directory && !parsed.parts.length)) throw new Error('Invalid local path');
  let observed = parsed.root;
  for (const [index, part] of parsed.parts.entries()) {
    observed = path.join(observed, part);
    checkedEntry(observed, directory || index < parsed.parts.length - 1);
  }
  // Traversal permission on ancestors can differ from permission to open
  // those ancestors for native realpath. Resolve only the validated endpoint.
  const canonical = fs.realpathSync.native(observed);
  if (!matchesLocation(parsed, canonical, directory)) {
    throw new Error('Unexpected path resolution');
  }
  fs.accessSync(canonical, fs.constants.R_OK | (directory && !WINDOWS ? fs.constants.X_OK : 0));
  return canonical;
}

function matchesLocation(candidate, canonical, directory) {
  const expected = localPath(canonical);
  if (!candidate || !expected || candidate.root !== expected.root ||
      candidate.parts.length !== expected.parts.length) return false;
  let parent = expected.root;
  for (const [index, part] of expected.parts.entries()) {
    const spelling = candidate.parts[index];
    if (!plausibleName(spelling, part)) return false;
    const known = path.join(parent, part);
    // On Windows a different spelling may name an 8.3 alias. Inspect only a
    // plausible component in the already verified parent before proceeding.
    if (spelling !== part) {
      const needsDirectory = directory || index < expected.parts.length - 1;
      const actual = checkedEntry(path.join(parent, spelling), needsDirectory);
      const target = checkedEntry(known, needsDirectory);
      if (target.ino === 0n || actual.ino !== target.ino || actual.dev !== target.dev) return false;
    }
    parent = known;
  }
  return true;
}

function boundRoot(reportedCwd) {
  const launched = checkedPath(process.argv[1], false);
  const root = path.resolve(__dirname, '../..');
  if (launched !== path.join(root, '.codex', 'hooks', 'session-start.cjs') ||
      checkedPath(process.cwd(), true) !== root || !matchesLocation(localPath(reportedCwd), root, true)) return null;
  return root;
}

function diagnostics(value) {
  return Array.isArray(value) && value.every(item => object(item) &&
    typeof item.code === 'string' && item.code.length > 0 && typeof item.message === 'string');
}

function statusMessage(body, exit) {
  if (!object(body) || !['ok', 'data', 'warnings', 'errors'].every(key => Object.hasOwn(body, key)) ||
      !diagnostics(body.errors) || !diagnostics(body.warnings)) return UNAVAILABLE;

  if (exit === 1 && body.ok === false && body.data === null && body.errors.length > 0) {
    if (body.errors.every(item => item.code === 'SYNC_LOCKED')) return 'Status unavailable because a sync lock was observed.';
    if (body.errors.every(item => ['RECOVERY_REQUIRED', 'SYNC_PLAN_MISMATCH'].includes(item.code))) {
      return 'Status unavailable because the sync read gate reported a recovery condition.';
    }
    return UNAVAILABLE;
  }

  const data = body.data;
  if (exit !== 0 || body.ok !== true || body.errors.length !== 0 || !object(data) ||
      data.status !== 'clear' || data.readable !== true || !Object.hasOwn(data, 'state')) return UNAVAILABLE;
  const { state } = data;
  if (!body.warnings.every(item => item.code === 'SOURCE_FRESHNESS_NOT_CHECKED' ||
      (item.code === 'NO_RECORDED_SYNC_STATE' && state === null))) return UNAVAILABLE;
  if (state === null) return 'Sync metadata is readable. No recorded sync state was observed.';
  // The accepted read gate only returns completed states. Check the relevant
  // wire fields and their consistency. Core owns the persisted-state contract.
  if (!object(state) || state.schema_version !== 1 || state.phase !== 'completed' ||
      state.recovery_required !== false || typeof state.transaction_id !== 'string' ||
      state.transaction_id.length !== 32 || !/^[a-f0-9]{32}$/.test(state.transaction_id) ||
      typeof state.plan_hash !== 'string' || state.plan_hash.length !== 71 ||
      !/^sha256:[a-f0-9]{64}$/.test(state.plan_hash)) return UNAVAILABLE;

  if (state.outcome === 'rolled_back' && state.status === 'failed') return 'Recorded sync status is failed.';
  if (state.outcome === 'committed') {
    if (state.status === 'pending') return 'Recorded sync status is pending.';
    if (state.status === 'synced') return 'Recorded sync status is synced.';
  }
  return UNAVAILABLE;
}

function observeStatus(entry, root) {
  return new Promise(resolve => {
    // An absolute Node executable needs no PATH. Windows retains its inherited
    // system directory for process startup. Node startup overrides stay out.
    const env = WINDOWS && process.env.SystemRoot ? { SystemRoot: process.env.SystemRoot } : {};
    const child = spawn(process.execPath, [entry, 'status', '--root', root, '--json'], {
      cwd: root, env, shell: false, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
    });
    const chunks = [];
    let size = 0;
    let failed = false;
    function cancel() {
      if (failed) return;
      failed = true;
      child.kill('SIGKILL');
      child.stdout.destroy();
      child.stderr.destroy();
    }
    const timer = setTimeout(cancel, CLI_TIMEOUT);
    child.once('error', cancel);
    child.stdout.on('error', cancel);
    child.stderr.on('error', cancel);
    child.stdout.on('data', chunk => {
      size += chunk.length;
      if (size > CAPTURE_BYTES) cancel();
      else if (!failed) chunks.push(chunk);
    });
    child.stderr.on('data', cancel);
    child.once('close', (exit, signal) => {
      clearTimeout(timer);
      if (failed || signal) return resolve(UNAVAILABLE);
      try { resolve(statusMessage(parseJson(Buffer.concat(chunks, size)), exit)); }
      catch { resolve(UNAVAILABLE); }
    });
  });
}

async function main() {
  let message = UNAVAILABLE;
  try {
    const event = await readEvent('SessionStart');
    const root = event && boundRoot(event.cwd);
    const binding = process.env.CODEX_AGENT_HARNESS_CLI;
    if (root && process.versions.node.split('.')[0] === '24' && /\.(?:cjs|mjs|js)$/i.test(binding ?? '')) {
      const entry = checkedPath(binding, false);
      if (/\.(?:cjs|mjs|js)$/i.test(entry) && path.dirname(entry) !== __dirname) {
        message = await observeStatus(entry, root);
      }
    }
  } catch {}
  advisory('Harness sync status. ' + message + REMINDER);
}

void main();
