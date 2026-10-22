const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { ApiManager } = require('../dist/api-manager.js');
const { FileReporter } = require('../dist/utils/file-reporter.js');
const { CliManager } = require('../dist/utils/cli-manager.js');
const { runTestsForApi } = require('../dist/utils/test-runner.js');
const { createMockRestServer } = require('../mock/server.cjs');

test('xlarge suite sends a generated one-megabyte payload', {
  skip: process.env.TRASHPANDA_XLARGE !== '1',
}, async () => {
  const server = createMockRestServer();
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'trashpanda-xlarge-e2e-'));
  const originalCwd = process.cwd();
  const originalNoBars = CliManager.noBars;
  process.chdir(directory);
  CliManager.noBars = true;
  FileReporter.restReporter = new FileReporter('rest');
  FileReporter.errorReporter = new FileReporter('errors');

  try {
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const configuration = {
      swagger: path.resolve(__dirname, '../mock/openapi.yaml'),
      api: `http://127.0.0.1:${server.address().port}`,
      hasAuth: false,
      suites: ['xlarge_payloads'],
      skip: [],
      match: [],
    };
    const manager = new ApiManager(configuration);
    const info = await manager.scanApis([]);
    const api = info.apis.find((entry) => entry.path === '/payload/xlarge');
    const tests = manager.prepare({ ...info, apis: [api] });
    const generated = tests['/payload/xlarge'].post.filter((entry) =>
      entry.expectSuccess && entry.name.includes('valid data'),
    ).slice(0, 1);

    assert.equal(generated.length, 1);
    assert.equal(await runTestsForApi(
      null,
      null,
      null,
      { ...tests, '/payload/xlarge': { post: generated } },
      ['post'],
      '/payload/xlarge',
      configuration,
    ), 0);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    process.chdir(originalCwd);
    CliManager.noBars = originalNoBars;
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
