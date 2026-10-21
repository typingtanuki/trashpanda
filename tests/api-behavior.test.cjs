const assert = require('node:assert/strict');
const test = require('node:test');
const { ApiManager, assertSupportedRequestMediaTypes } = require('../dist/api-manager.js');
const { redactHeaders, shouldSendBody } = require('../dist/utils/rest.js');
const { runTestsForApi } = require('../dist/utils/test-runner.js');
const { CliManager } = require('../dist/utils/cli-manager.js');

test('request bodies preserve falsy JSON values and omit blanks', () => {
  for (const value of [false, 0, '']) assert.equal(shouldSendBody(value), true);
  for (const value of [null, undefined, 'OPTIONAL_BLANK']) assert.equal(shouldSendBody(value), false);
});

test('authorization is redacted in exported request headers', () => {
  assert.deepEqual(redactHeaders({ Authorization: 'Bearer secret', accept: 'application/json' }), {
    Authorization: '[REDACTED]',
    accept: 'application/json',
  });
});

test('non-JSON-only request bodies are rejected with an explicit message', () => {
  assert.throws(
    () => assertSupportedRequestMediaTypes({ 'multipart/form-data': {} }, 'POST /upload'),
    /only application.*supported/,
  );
  assert.doesNotThrow(() => assertSupportedRequestMediaTypes({ 'application/json': {} }, 'POST /data'));
});

test('unauthenticated test runs do not request a login token', async () => {
  const originalFetch = global.fetch;
  const originalLog = CliManager.log;
  global.fetch = async () => { throw new Error('unexpected login request'); };
  CliManager.log = () => {};
  try {
    await runTestsForApi(null, null, null, { '/items': { GET: [] } }, [], '/items', {
      hasAuth: false,
      suites: [],
      api: 'http://localhost',
    });
  } finally {
    global.fetch = originalFetch;
    CliManager.log = originalLog;
  }
});

test('test runner reports the maximum request duration', async () => {
  const originalLog = CliManager.log;
  const messages = [];
  CliManager.log = (message) => messages.push(String(message));
  const result = (duration) => ({
    duration,
    cause: null,
    headers: {},
    body: { value: null },
    url: 'http://localhost/items',
    status: 200,
    statusText: 'OK',
    responseText: '',
    responseHeaders: {},
  });
  try {
    await runTestsForApi(null, null, null, {
      '/items': { GET: [
        { executor: async () => result(4000), errors: [] },
        { executor: async () => result(2000), errors: [] },
      ] },
    }, ['GET'], '/items', { hasAuth: false, suites: [], api: 'http://localhost' });
  } finally {
    CliManager.log = originalLog;
  }
  assert.ok(messages.some((message) => message.includes('4000')));
});

test('configured skips take precedence over positional endpoint matches', () => {
  const manager = new ApiManager({ skip: ['/private'], match: [], suites: [] });
  assert.equal(manager.apiMatch('/private/users', ['/private']), false);
  assert.equal(manager.apiMatch('/public/users', ['/users']), true);
});
