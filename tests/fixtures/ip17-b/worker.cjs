'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const {applyUpgradeFixture} = require('../../../dist/upgrade/executor');
const {recoverUpgradeFixture} = require('../../../dist/upgrade/recovery');
const {validateCompatibilityRegistry} = require('../../../dist/upgrade');
const {MIGRATION_REGISTRY} = require('../../../dist/migration');

process.once('message', async ({root, directory, definition, review, index, decision}) => {
  const registry = validateCompatibilityRegistry(definition, MIGRATION_REGISTRY);
  if (decision) {
    try { process.send({unexpectedOutcome: (await recoverUpgradeFixture(root, directory, registry, decision)).outcome}); }
    catch (error) { process.send({codes: error.codes ?? [error.code]}); }
    process.disconnect();
    return;
  }
  const until = path.join(root, '.harness', 'upgrade-staging', 'publish-' + index + '.bin');
  const unlink = fs.unlink;
  fs.unlink = async name => {
    await unlink(name);
    if (name === until) {
      process.send({checkpoint: index});
      await new Promise(() => { setInterval(() => {}, 1000); });
    }
  };
  try {
    const result = await applyUpgradeFixture(root, directory, registry, review);
    process.send({unexpectedOutcome: result.outcome});
    process.disconnect();
  } catch (error) {
    process.send({codes: error.codes ?? [error.code]});
    process.disconnect();
    process.exitCode = 1;
  }
});
