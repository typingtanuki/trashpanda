const assert = require('node:assert/strict');
const test = require('node:test');
const { ApiManager } = require('../dist/api-manager.js');
const { shouldSendBody } = require('../dist/utils/rest.js');

test('request bodies preserve falsy JSON values and omit blanks', () => {
  for (const value of [false, 0, '']) assert.equal(shouldSendBody(value), true);
  for (const value of [null, undefined, 'OPTIONAL_BLANK']) assert.equal(shouldSendBody(value), false);
});

test('configured skips take precedence over positional endpoint matches', () => {
  const manager = new ApiManager({ skip: ['/private'], match: [], suites: [] });
  assert.equal(manager.apiMatch('/private/users', ['/private']), false);
  assert.equal(manager.apiMatch('/public/users', ['/users']), true);
});
