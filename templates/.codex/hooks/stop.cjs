'use strict';

const { advisory, readEvent } = require('./io.cjs');

async function main() {
  const event = await readEvent('Stop');
  if (event?.stop_hook_active === false) {
    advisory('If the developer-authorized task changed source or Knowledge, review the actual changes, relevant tests and evidence, and whether an explicitly authorized sync review is needed.');
  }
}

void main();
