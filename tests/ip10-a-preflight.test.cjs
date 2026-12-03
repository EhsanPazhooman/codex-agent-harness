const { test } = require('node:test');
const assert = require('node:assert/strict');
const { preflightContextInput } = require('../dist/context/preflight');
const { QueryBudget, QUERY_WORK_LIMIT, RESULT_BYTE_LIMIT, admitsBytes } = require('../dist/context/budget');

test('context preflight rejects proxies and accessors without invoking traps', () => {
 let calls = 0;
 const proxy = new Proxy({}, { ownKeys() { calls++; throw Error('trap'); } });
 assert.throws(() => preflightContextInput({ nested: proxy }), { code: 'INVALID_CONTRACT' });
 const value = {}; Object.defineProperty(value, 'x', { enumerable: true, get() { calls++; throw Error('getter'); } });
 assert.throws(() => preflightContextInput(value), { code: 'INVALID_CONTRACT' });
 assert.equal(calls, 0);
 assert.doesNotThrow(() => preflightContextInput({ nested: [1, null, 'ok'] }));
});

test('context preflight enforces inclusive bytes and rejects malformed structures', () => {
 assert.doesNotThrow(() => preflightContextInput('a'.repeat(1048576)));
 assert.throws(() => preflightContextInput('a'.repeat(1048577)), { code: 'CONTEXT_LIMIT' });
 assert.throws(() => preflightContextInput([, 1]), { code: 'INVALID_CONTRACT' });
 const cyclic = {}; cyclic.x = cyclic;
 assert.throws(() => preflightContextInput(cyclic), { code: 'INVALID_CONTRACT' });
});

test('context budget admits exact limits and refuses one over without changing counter', () => {
 const budget = new QueryBudget();
 assert.equal(budget.charge(QUERY_WORK_LIMIT), true);
 assert.equal(budget.charge(1), false);
 assert.equal(budget.work, QUERY_WORK_LIMIT);
 assert.equal(admitsBytes(RESULT_BYTE_LIMIT - 1, 1), true);
 assert.equal(admitsBytes(RESULT_BYTE_LIMIT, 1), false);
});
