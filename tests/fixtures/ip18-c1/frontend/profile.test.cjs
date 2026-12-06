const assert = require('node:assert/strict');
const { test } = require('node:test');

test('profile requests encode the path segment and preserve the legacy label', async () => {
  const { fetchProfile, profileLabel } = await import('./profile-api.ts');
  const profile = await fetchProfile('u/1', async route => {
    assert.equal(route, '/profiles/u%2F1');
    return { id: 'u/1', name: 'Ada' };
  });
  assert.equal(profileLabel(profile), 'Ada');
});
