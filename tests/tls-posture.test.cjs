const { execFile } = require("node:child_process");
const { promisify } = require("node:util");
const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const fsPromises = require("node:fs/promises");
const net = require("node:net");
const path = require("node:path");
const tls = require("node:tls");
const { inspectTls } = require("../dist/security/tls-check.js");
const execFileAsync = promisify(execFile);

const certificate = fs.readFileSync(
	path.join(__dirname, "tls-localhost-cert.pem"),
);
const privateKey = fs.readFileSync(
	path.join(__dirname, "tls-localhost-key.pem"),
);

test("TLS posture check sends SNI and records certificate and negotiated evidence", async () => {
	let observedServername;
	const server = tls.createServer({
		cert: certificate,
		key: privateKey,
		SNICallback: (servername, callback) => {
			observedServername = servername;
			callback(
				null,
				tls.createSecureContext({ cert: certificate, key: privateKey }),
			);
		},
	});
	await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
	try {
		const result = await inspectTls(
			`https://localhost:${server.address().port}/api`,
		);
		assert.equal(result.supported, true);
		assert.equal(result.servername, "localhost");
		assert.equal(observedServername, "localhost");
		assert.match(result.protocol, /^TLSv1\.[23]$/);
		assert.ok(result.cipher);
		assert.match(result.certificate.subject, /CN=localhost/);
		assert.ok(result.certificate.fingerprint256);
		assert.equal(result.hostnameValid, true);
		assert.equal(result.chainTrusted, false);
		assert.ok(result.authorizationError);
		assert.ok(result.issues.some((issue) => issue.includes("not trusted")));
	} finally {
		await new Promise((resolve, reject) =>
			server.close((error) => (error ? reject(error) : resolve())),
		);
	}
});

test("TLS inspection reports HTTP and unreachable endpoints explicitly", async () => {
	const httpResult = await inspectTls("http://127.0.0.1/api");
	assert.equal(httpResult.supported, false);
	assert.match(httpResult.issues[0], /requires an HTTPS endpoint/);
	assert.equal(httpResult.port, 80);

	const probe = net.createServer();
	await new Promise((resolve) => probe.listen(0, "127.0.0.1", resolve));
	const port = probe.address().port;
	await new Promise((resolve, reject) =>
		probe.close((error) => (error ? reject(error) : resolve())),
	);
	const unreachable = await inspectTls(`https://127.0.0.1:${port}/`);
	assert.equal(unreachable.supported, true);
	assert.equal(unreachable.protocol, undefined);
	assert.match(unreachable.issues[0], /TLS connection failed/);
});
test("CLI runs the TLS suite and writes certificate evidence", async () => {
	const server = tls.createServer({ cert: certificate, key: privateKey });
	await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
	const directory = await fsPromises.mkdtemp(
		path.join(require("node:os").tmpdir(), "trashpanda-tls-cli-"),
	);
	try {
		const api = `https://127.0.0.1:${server.address().port}/`;
		const collectionPath = path.join(directory, "collection.json");
		const configPath = path.join(directory, "tls-config.json");
		await fsPromises.writeFile(
			collectionPath,
			JSON.stringify({
				info: {
					schema:
						"https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
				},
				item: [],
			}),
		);
		await fsPromises.writeFile(
			configPath,
			JSON.stringify({
				protocol: "postman",
				postmanCollection: collectionPath,
				api,
				hasAuth: false,
				user: "",
				password: "",
				loginEndpoint: "",
				loginPayload: "",
				skip: [],
				match: [],
				suites: ["tls_checks"],
			}),
		);
		const { stdout, stderr } = await execFileAsync(
			process.execPath,
			[
				path.resolve(__dirname, "../dist/trashpanda.js"),
				"--config",
				configPath,
			],
			{ cwd: directory, encoding: "utf8", timeout: 10_000 },
		);
		assert.match(stdout + stderr, /TLS https:\/\/127\.0\.0\.1:/);
		const errorLog = (await fsPromises.readdir(directory)).find(
			(name) =>
				name.startsWith("trashpanda-tls-config-") &&
				name.endsWith("-errors.txt"),
		);
		assert.ok(errorLog, "run-specific error log exists");
		const evidence = await fsPromises.readFile(
			path.join(directory, errorLog),
			"utf8",
		);
		assert.match(evidence, /TLS posture evidence/);
		assert.match(evidence, /fingerprint256/);
	} finally {
		await new Promise((resolve, reject) =>
			server.close((error) => (error ? reject(error) : resolve())),
		);
		await fsPromises.rm(directory, { recursive: true, force: true });
	}
});
