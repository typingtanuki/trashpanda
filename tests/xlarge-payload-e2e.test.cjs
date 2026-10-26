const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { ApiManager } = require("../dist/api-manager.js");
const { FileReporter } = require("../dist/utils/file-reporter.js");
const { CliManager } = require("../dist/utils/cli-manager.js");
const { runTestsForApi } = require("../dist/utils/test-runner.js");
const { createMockRestServer } = require("../mock/server.cjs");

test("xlarge suite sends a generated one-megabyte payload", {
	skip: process.env.TRASHPANDA_XLARGE !== "1",
}, async () => {
	const server = createMockRestServer();
	const directory = fs.mkdtempSync(
		path.join(os.tmpdir(), "trashpanda-xlarge-e2e-"),
	);
	const originalCwd = process.cwd();
	const originalNoBars = CliManager.noBars;
	const originalFetch = global.fetch;
	process.chdir(directory);
	CliManager.noBars = true;
	FileReporter.restReporter = new FileReporter("rest");
	FileReporter.errorReporter = new FileReporter("errors");

	try {
		await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
		const configuration = {
			swagger: path.resolve(__dirname, "../mock/openapi.yaml"),
			api: `http://127.0.0.1:${server.address().port}`,
			hasAuth: false,
			suites: ["xlarge_payloads"],
			skip: [],
			match: [],
		};
		const manager = new ApiManager(configuration);
		const info = await manager.scanApis([]);
		const xlargeApi = info.apis.find(
			(entry) => entry.path === "/payload/xlarge",
		);
		const xlargeTests = manager.prepare({ ...info, apis: [xlargeApi] });
		const xlargeValid = xlargeTests["/payload/xlarge"].post
			.filter(
				(entry) => entry.expectSuccess && entry.name.includes("valid data"),
			)
			.slice(0, 1);
		assert.equal(xlargeValid.length, 1);

		const largeApi = info.apis.find((entry) => entry.path === "/payload/large");
		const largeTests = manager.prepare({ ...info, apis: [largeApi] });
		const xlargeSuiteCases = largeTests["/payload/large"].post.filter(
			(entry) => entry.expectSuccess && entry.name.includes("large data"),
		);
		assert.equal(xlargeSuiteCases.length, 1);

		const sentPayloads = {};
		global.fetch = async (url, request) => {
			for (const route of ["/payload/xlarge", "/payload/large"]) {
				if (String(url).endsWith(route)) {
					sentPayloads[route] = JSON.parse(request.body);
				}
			}
			return originalFetch(url, request);
		};
		for (const [route, cases, tests] of [
			["/payload/xlarge", xlargeValid, xlargeTests],
			["/payload/large", xlargeSuiteCases, largeTests],
		]) {
			assert.equal(
				await runTestsForApi(
					null,
					null,
					null,
					{ ...tests, [route]: { post: cases } },
					["post"],
					route,
					configuration,
				),
				0,
			);
			assert.equal(sentPayloads[route].length, 1_000_000);
		}
	} finally {
		await new Promise((resolve, reject) =>
			server.close((error) => (error ? reject(error) : resolve())),
		);
		process.chdir(originalCwd);
		CliManager.noBars = originalNoBars;
		global.fetch = originalFetch;
		fs.rmSync(directory, { recursive: true, force: true });
	}
});
