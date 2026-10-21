const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { createMockRestServer } = require('../mock/server.cjs');

function runCli(directory, configFile, endpoint) {
  return new Promise((resolve, reject) => {
    const cli = path.resolve(__dirname, '../dist/trashpanda.js');
    const child = spawn(process.execPath, [cli, '--config', configFile, endpoint], { cwd: directory });
    let output = '';
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk) => { output += chunk; });
    child.stderr.on('data', (chunk) => { output += chunk; });
    child.on('error', reject);
    const timeout = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error(`CLI timed out: ${output}`));
    }, 30_000);
    child.on('close', (code) => {
      clearTimeout(timeout);
      resolve({ code, output });
    });
  });
}

test('CLI loads JSON configuration, filters endpoints, and exits nonzero for detected failures', async () => {
  const server = createMockRestServer();
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'trashpanda-cli-e2e-'));
  try {
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const configFile = path.join(directory, 'e2e.json');
    fs.writeFileSync(configFile, JSON.stringify({
      swagger: path.resolve(__dirname, '../mock/openapi.yaml'),
      api: `http://127.0.0.1:${server.address().port}`,
      user: '',
      password: '',
      hasAuth: false,
      loginEndpoint: '',
      loginPayload: '',
      skip: ['/health'],
      match: [],
      suites: [],
    }));

    const filtered = await runCli(directory, configFile, '/health');
    assert.equal(filtered.code, 0, filtered.output);
    assert.match(filtered.output, /APIs: 0/);

    const failing = await runCli(directory, configFile, '/broken');
    assert.equal(failing.code, 1, failing.output);
    assert.match(failing.output, /APIs: 1/);
    assert.match(failing.output, /Failures: 1/);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
