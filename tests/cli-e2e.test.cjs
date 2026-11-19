const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { createMockRestServer } = require("../mock/server.cjs");

function runCli(directory, configFile, endpoint) {
	return new Promise((resolve, reject) => {
		const cli = path.resolve(__dirname, "../dist/trashpanda.js");
		fs.writeFileSync(
			path.join(directory, "package.json"),
			JSON.stringify({
				scripts: { trash: `node "${cli.replaceAll('"', '\\"')}"` },
			}),
		);
		const cliArgs = ["--", "--config", configFile];
		if (endpoint) cliArgs.push(endpoint);
		const child = spawn("pnpm", ["--dir", directory, "trash", ...cliArgs], {
			cwd: directory,
		});
		let output = "";
		child.stdout.setEncoding("utf8");
		child.stderr.setEncoding("utf8");
		child.stdout.on("data", (chunk) => {
			output += chunk;
		});
		child.stderr.on("data", (chunk) => {
			output += chunk;
		});
		child.on("error", reject);
		const timeout = setTimeout(() => {
			child.kill("SIGKILL");
			reject(new Error(`CLI timed out: ${output}`));
		}, 30_000);
		child.on("close", (code) => {
			clearTimeout(timeout);
			resolve({ code, output });
		});
	});
}

test("CLI loads JSON config through pnpm and filters endpoints", async () => {
	const server = createMockRestServer();
	const directory = fs.mkdtempSync(
		path.join(os.tmpdir(), "trashpanda-cli-e2e-"),
	);
	try {
		await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
		const configFile = path.join(directory, "e2e.json");
		const configuration = {
			swagger: path.resolve(__dirname, "../mock/openapi.yaml"),
			api: `http://127.0.0.1:${server.address().port}`,
			user: "",
			password: "",
			hasAuth: false,
			loginEndpoint: "",
			loginPayload: "",
			skip: [],
			match: ["/health"],
			suites: [],
		};
		fs.writeFileSync(configFile, JSON.stringify(configuration));

		const unfiltered = await runCli(directory, configFile);
		assert.equal(unfiltered.code, 0, unfiltered.output);
		assert.match(unfiltered.output, /APIs: 1/);

		configuration.skip = ["/health"];
		configuration.match = [];
		fs.writeFileSync(configFile, JSON.stringify(configuration));

		const filtered = await runCli(directory, configFile, "/health");
		assert.equal(filtered.code, 0, filtered.output);
		assert.match(filtered.output, /APIs: 0/);

		const failing = await runCli(directory, configFile, "/broken");
		assert.equal(failing.code, 1, failing.output);
		assert.match(failing.output, /APIs: 1/);
		const reports = fs
			.readdirSync(directory)
			.filter((name) => name.endsWith(".adoc"));
		assert.equal(reports.length, 1);
		const previousReport = fs.readFileSync(
			path.join(directory, reports[0]),
			"utf8",
		);
		configuration.skip = [];
		configuration.match = ["/health"];
		fs.writeFileSync(configFile, JSON.stringify(configuration));
		const cleanRun = await runCli(directory, configFile);
		assert.equal(cleanRun.code, 0, cleanRun.output);
		assert.match(cleanRun.output, /APIs: 1/);
		assert.deepEqual(
			fs.readdirSync(directory).filter((name) => name.endsWith(".adoc")),
			reports,
		);
		assert.equal(
			fs.readFileSync(path.join(directory, reports[0]), "utf8"),
			previousReport,
		);
	} finally {
		await new Promise((resolve, reject) =>
			server.close((error) => (error ? reject(error) : resolve())),
		);
		fs.rmSync(directory, { recursive: true, force: true });
	}
});
