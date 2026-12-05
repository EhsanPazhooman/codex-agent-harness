'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const {UpgradeFiles} = require('../../../dist/upgrade/transaction-fs');
const {applyMigrationFixture, recoverMigrationFixture} = require('../../../dist/migration/fixture-transaction');

async function exists(name) {
  try { await fs.lstat(name); return true; }
  catch (error) { if (error.code === 'ENOENT') return false; throw error; }
}

async function run() {
  const [mode, root, fingerprint] = process.argv.slice(2);
  const review = {fingerprint, reason: 'Reviewed synthetic fixture evidence'};
  if (mode === 'partial') {
    const flush = UpgradeFiles.prototype.flushDirectory;
    UpgradeFiles.prototype.flushDirectory = async function (absolute, expected) {
      await flush.call(this, absolute, expected);
      if (absolute !== path.join(root, '.harness/upgrade-staging')) return;
      if (await exists(path.join(absolute, 'applying.mark')) &&
          !await exists(path.join(absolute, 'publish-0.bin')) && await exists(path.join(absolute, 'publish-1.bin'))) process.exit(79);
    };
  } else if (mode === 'committed') {
    UpgradeFiles.prototype.cleanup = async function () { process.exit(80); };
  } else if (mode === 'cleanup-fault') {
    const unlink = fs.unlink;
    fs.unlink = async function (absolute) {
      if (absolute === path.join(root, '.harness/upgrade-staging/backup-0.bin')) {
        throw Object.assign(new Error('fixture cleanup fault'), {code: 'EIO'});
      }
      return unlink(absolute);
    };
  } else if (mode === 'hold-recovery') {
    const create = UpgradeFiles.prototype.create;
    UpgradeFiles.prototype.create = async function (name, ...args) {
      if (name === 'rolling-back.mark') {
        await new Promise(resolve => {
          process.on('message', resolve);
          process.send('ready');
        });
        process.disconnect();
      }
      return create.call(this, name, ...args);
    };
    const result = await recoverMigrationFixture(root, {...review, action: 'rollback', confirmQuiescent: true});
    process.stdout.write(JSON.stringify(result));
    return;
  } else {
    throw new Error('Unrecognized fixture worker mode');
  }
  await applyMigrationFixture(root, review);
  throw new Error('Expected process interruption did not occur');
}

run().catch(error => {
  process.stderr.write((error.code ?? 'FIXTURE_WORKER_FAILED') + '\n');
  process.exitCode = 1;
});
