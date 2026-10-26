const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const test = require("node:test");
const { GraphQLManager } = require("../dist/graphql/graphql-manager.js");
const { FileReporter } = require("../dist/utils/file-reporter.js");
const { CliManager } = require("../dist/utils/cli-manager.js");
const { runTestsForApi } = require("../dist/utils/test-runner.js");
const { createMockGraphQLServer } = require("../mock/graphql-server.cjs");

function runCli(directory, configFile, operation) {
	return new Promise((resolve, reject) => {
		const cli = path.resolve(__dirname, "../dist/trashpanda.js");
		const child = spawn(
			process.execPath,
			[cli, "--config", configFile, operation],
			{
				cwd: directory,
			},
		);
		let output = "";
		child.stdout.setEncoding("utf8");
		child.stderr.setEncoding("utf8");
		child.stdout.on("data", (chunk) => (output += chunk));
		child.stderr.on("data", (chunk) => (output += chunk));
		const timeout = setTimeout(() => {
			child.kill("SIGKILL");
			reject(new Error(`GraphQL CLI timed out: ${output}`));
		}, 30_000);
		child.on("error", reject);
		child.on("close", (code) => {
			clearTimeout(timeout);
			resolve({ code, output });
		});
	});
}

function configurationFor(server, suites = []) {
	return {
		protocol: "graphql",
		schema: path.resolve(__dirname, "../mock/schema.graphql"),
		api: `http://127.0.0.1:${server.address().port}`,
		user: "",
		password: "",
		hasAuth: false,
		loginEndpoint: "",
		loginPayload: "",
		skip: [],
		match: [],
		suites,
	};
}

test("local GraphQL SDL generates valid operations and rejects invalid inputs", async () => {
	const server = createMockGraphQLServer();
	const directory = fs.mkdtempSync(
		path.join(os.tmpdir(), "trashpanda-graphql-"),
	);
	const originalCwd = process.cwd();
	const originalNoBars = CliManager.noBars;
	process.chdir(directory);
	CliManager.noBars = true;
	FileReporter.restReporter = new FileReporter("graphql-rest");
	FileReporter.errorReporter = new FileReporter("graphql-errors");

	try {
		await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
		const configuration = configurationFor(server, [
			"malformed_requests",
			"side_injection",
			"advanced_strings",
		]);
		const manager = new GraphQLManager(configuration);
		const info = await manager.scanApis([]);
		assert.deepEqual(
			info.apis.map((api) => api.path).sort(),
			[
				"/graphql/mutation.echo",
				"/graphql/query.greeting",
				"/graphql/query.health",
				"/graphql/query.node",
				"/graphql/query.profile",
				"/graphql/query.search",
				"/graphql/query.counter",
				"/graphql/mutation.incrementCounter",
			].sort(),
		);

		for (const api of info.apis) {
			const tests = manager.prepare({ ...info, apis: [api] });
			const operationTests = tests[api.rootPath].post;
			assert.ok(operationTests.some((entry) => entry.expectSuccess));
			assert.ok(operationTests.some((entry) => !entry.expectSuccess));
			assert.equal(
				await runTestsForApi(
					null,
					null,
					null,
					tests,
					["post"],
					api.rootPath,
					configuration,
				),
				0,
			);
		}
	} finally {
		await new Promise((resolve, reject) =>
			server.close((error) => (error ? reject(error) : resolve())),
		);
		process.chdir(originalCwd);
		CliManager.noBars = originalNoBars;
		fs.rmSync(directory, { recursive: true, force: true });
	}
});

test("CLI imports a local GraphQL SDL file from configuration", async () => {
	const server = createMockGraphQLServer();
	const directory = fs.mkdtempSync(
		path.join(os.tmpdir(), "trashpanda-graphql-cli-"),
	);
	try {
		await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
		const configFile = path.join(directory, "graphql.json");
		fs.writeFileSync(configFile, JSON.stringify(configurationFor(server)));
		const result = await runCli(directory, configFile, "query.health");
		assert.equal(result.code, 0, result.output);
		assert.match(result.output, /Found 1 GraphQL operations/);
		assert.match(result.output, /Failures: 0/);
	} finally {
		await new Promise((resolve, reject) =>
			server.close((error) => (error ? reject(error) : resolve())),
		);
		fs.rmSync(directory, { recursive: true, force: true });
	}
});

test("GraphQL schema imports over introspection with configured authentication", async () => {
	const server = createMockGraphQLServer({ requireAuth: true });
	try {
		await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
		const configuration = {
			...configurationFor(server),
			schema: "",
			introspectSchema: true,
			hasAuth: true,
			user: "mock-user",
			password: "mock-password",
			loginEndpoint: "",
			loginPayload: '{"username":"{username}","password":"{password}"}',
		};
		const manager = new GraphQLManager(configuration);
		const info = await manager.scanApis(["query.health"]);
		assert.deepEqual(
			info.apis.map((api) => api.path),
			["/graphql/query.health"],
		);
	} finally {
		await new Promise((resolve, reject) =>
			server.close((error) => (error ? reject(error) : resolve())),
		);
	}
});

test("GraphQL schema import gives an actionable error when introspection is disabled", async () => {
	const server = createMockGraphQLServer({ introspectionEnabled: false });
	try {
		await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
		const configuration = {
			...configurationFor(server),
			schema: "",
			introspectSchema: true,
		};
		await assert.rejects(
			new GraphQLManager(configuration).scanApis([]),
			/introspection was rejected/i,
		);
	} finally {
		await new Promise((resolve, reject) =>
			server.close((error) => (error ? reject(error) : resolve())),
		);
	}
});

test("GraphQL resource-exhaustion suite creates bounded deep-query and amount probes", async () => {
	const server = createMockGraphQLServer({ maxDepth: 4, maxListAmount: 100 });
	try {
		await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
		const configuration = configurationFor(server, [
			"graphql_resource_exhaustion",
		]);
		const manager = new GraphQLManager(configuration);
		const info = await manager.scanApis(["query.profile", "query.search"]);
		const tests = manager.prepare(info);
		for (const api of info.apis) {
			const probes = tests[api.rootPath].post.filter((entry) =>
				entry.name.startsWith("GraphQL selection depth"),
			);
			assert.equal(probes.length, 1);
			assert.equal((await probes[0].executor("")).cause, null);
		}
		const searchApi = info.apis.find((api) =>
			api.path.endsWith("query.search"),
		);
		const amountProbe = tests[searchApi.rootPath].post.find((entry) =>
			entry.name.includes("amount above 1000"),
		);
		assert.ok(amountProbe);
		assert.equal((await amountProbe.executor("")).cause, null);
	} finally {
		await new Promise((resolve, reject) =>
			server.close((error) => (error ? reject(error) : resolve())),
		);
	}
});

test("GraphQL batching suite probes bounded aliases and operation arrays", async () => {
	const server = createMockGraphQLServer({ maxAliases: 2, maxBatchSize: 2 });
	try {
		await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
		const configuration = configurationFor(server, ["graphql_batching"]);
		const manager = new GraphQLManager(configuration);
		const info = await manager.scanApis(["query.health"]);
		const probes = manager
			.prepare(info)
			[info.apis[0].rootPath].post.filter(
				(entry) =>
					entry.name.startsWith("GraphQL alias") ||
					entry.name.startsWith("GraphQL batch"),
			);
		assert.deepEqual(
			probes.map((entry) => entry.name),
			[
				"GraphQL alias amplification over 10 fields is rejected",
				"GraphQL batch over 2 operations is rejected",
			],
		);
		for (const probe of probes)
			assert.equal((await probe.executor("")).cause, null);
	} finally {
		await new Promise((resolve, reject) =>
			server.close((error) => (error ? reject(error) : resolve())),
		);
	}
});

test("GraphQL schema-discovery suite reports observations without failing accepted or rejected probes", async () => {
	for (const [options, expected] of [
		[{}, [/schema details are discoverable/i, /field suggestions/i]],
		[
			{ introspectionEnabled: false, exposeSuggestions: false },
			[/was rejected/i, /no field suggestion/i],
		],
	]) {
		const server = createMockGraphQLServer(options);
		try {
			await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
			const configuration = configurationFor(server, [
				"graphql_schema_discovery",
			]);
			const manager = new GraphQLManager(configuration);
			const info = await manager.scanApis(["query.health", "query.profile"]);
			const tests = manager.prepare(info);
			const observations = tests[info.apis[0].rootPath].post.filter(
				(entry) =>
					entry.name.startsWith("GraphQL introspection") ||
					entry.name.startsWith("GraphQL field suggestion"),
			);
			assert.equal(observations.length, 2);
			const results = await Promise.all(
				observations.map((entry) => entry.executor("")),
			);
			assert.deepEqual(
				results.map((result) => result.cause),
				[null, null],
			);
			assert.match(results[0].observation, expected[0]);
			assert.match(results[1].observation, expected[1]);
		} finally {
			await new Promise((resolve, reject) =>
				server.close((error) => (error ? reject(error) : resolve())),
			);
		}
	}
});

test("GraphQL authorization probes compare anonymous and configured identities safely", async () => {
	const server = createMockGraphQLServer({
		enforceFieldAuth: true,
		enforceObjectAuth: true,
	});
	try {
		await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
		const configuration = {
			...configurationFor(server, ["graphql_authorization"]),
			hasAuth: true,
			graphqlAuthorizationProbes: [
				{
					name: "anonymous cannot read private field",
					query: '{ profile(id: "1") { privateNotes } }',
					identity: "anonymous",
					expected: "reject",
				},
				{
					name: "configured identity can read owned object",
					query: '{ profile(id: "1") { id } }',
					identity: "configured",
					expected: "allow",
				},
				{
					name: "direct ID access to another object is denied",
					query: '{ node(id: "2") { id } }',
					identity: "configured",
					expected: "reject",
				},
				{
					name: "relationship edge enforces object access",
					query: '{ profile(id: "1") { friend { id } } }',
					identity: "configured",
					expected: "reject",
				},
			],
		};
		const manager = new GraphQLManager(configuration);
		const info = await manager.scanApis(["query.profile"]);
		const tests = manager
			.prepare(info)
			[info.apis[0].rootPath].post.filter((entry) =>
				entry.name.startsWith("GraphQL authorization"),
			);
		assert.equal(tests.length, 4);
		for (const entry of tests) {
			const token = entry.name.includes("(anonymous)")
				? ""
				: "Bearer mock-graphql-token";
			assert.equal((await entry.executor(token)).cause, null, entry.name);
		}

		for (const query of [
			"mutation { incrementCounter }",
			`query { ${Array.from({ length: 21 }, (_, index) => `alias${index}: health`).join(" ")} }`,
			`query { profile(id: "1") { ${"friend { ".repeat(17)}id${" }".repeat(17)} } }`,
		]) {
			await assert.rejects(
				new GraphQLManager({
					...configuration,
					graphqlAuthorizationProbes: [
						{
							name: "invalid bounded probe",
							query,
							identity: "configured",
							expected: "allow",
						},
					],
				}).scanApis([]),
				/read-only query|depth\/size limits/,
			);
		}
	} finally {
		await new Promise((resolve, reject) =>
			server.close((error) => (error ? reject(error) : resolve())),
		);
	}
});

test("GraphQL mutation safety is explicit and verifies read-only and state-changing behavior", async () => {
	const server = createMockGraphQLServer({ enforceMutationAuth: true });
	try {
		await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
		const configuration = {
			...configurationFor(server, ["graphql_mutation_safety"]),
			hasAuth: true,
			graphqlMutationsEnabled: true,
			graphqlMutationProbes: [
				{
					name: "authorized counter update",
					query: "mutation { incrementCounter }",
					verifyQuery: "query { counter }",
					identity: "configured",
					expected: "allow",
				},
				{
					name: "anonymous counter update is denied",
					query: "mutation { incrementCounter }",
					verifyQuery: "query { counter }",
					identity: "anonymous",
					expected: "reject",
				},
			],
		};
		const manager = new GraphQLManager(configuration);
		const info = await manager.scanApis(["mutation.incrementCounter"]);
		const tests = manager
			.prepare(info)
			[info.apis[0].rootPath].post.filter((entry) =>
				entry.name.startsWith("GraphQL mutation safety"),
			);
		assert.equal(tests.length, 2);
		assert.equal(
			(await tests[0].executor("Bearer mock-admin-token")).cause,
			null,
		);
		assert.equal(
			(await tests[1].executor("Bearer mock-admin-token")).cause,
			null,
		);
		assert.equal(
			(
				await fetch(`http://127.0.0.1:${server.address().port}`, {
					method: "POST",
					headers: { "content-type": "application/json" },
					body: JSON.stringify({ query: "{ counter }" }),
				}).then((response) => response.json())
			).data.counter,
			1,
		);

		await assert.rejects(
			new GraphQLManager({
				...configuration,
				graphqlMutationsEnabled: false,
			}).scanApis([]),
			/graphqlMutationsEnabled=true/,
		);
	} finally {
		await new Promise((resolve, reject) =>
			server.close((error) => (error ? reject(error) : resolve())),
		);
	}
});

test("GraphQL injection probes use variables and only report conspicuous backend errors", async () => {
	for (const [options, hasLeak] of [
		[{}, false],
		[{ vulnerableInjection: true, leakErrors: true }, true],
	]) {
		const server = createMockGraphQLServer(options);
		try {
			await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
			const configuration = configurationFor(server, [
				"graphql_injection_errors",
			]);
			const manager = new GraphQLManager(configuration);
			const info = await manager.scanApis(["query.search"]);
			const probes = manager
				.prepare(info)
				[info.apis[0].rootPath].post.filter(
					(entry) =>
						entry.name.startsWith("GraphQL ") &&
						entry.name.endsWith("injection/error observation"),
				);
			assert.equal(probes.length, 4);
			const results = await Promise.all(
				probes.map((entry) => entry.executor("")),
			);
			assert.deepEqual(
				results.map((result) => result.cause),
				[null, null, null, null],
			);
			assert.equal(
				results.some((result) =>
					/may expose backend implementation details/i.test(result.observation),
				),
				hasLeak,
			);
		} finally {
			await new Promise((resolve, reject) =>
				server.close((error) => (error ? reject(error) : resolve())),
			);
		}
	}
});

test("GraphQL performance suite reports a slow operation", async () => {
	const server = createMockGraphQLServer({ delayMs: 10 });
	const directory = fs.mkdtempSync(
		path.join(os.tmpdir(), "trashpanda-graphql-performance-"),
	);
	const originalCwd = process.cwd();
	const originalNoBars = CliManager.noBars;
	process.chdir(directory);
	CliManager.noBars = true;
	FileReporter.restReporter = new FileReporter("graphql-performance-rest");
	FileReporter.errorReporter = new FileReporter("graphql-performance-errors");

	try {
		await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
		const configuration = configurationFor(server, ["performance"]);
		const manager = new GraphQLManager(configuration);
		const info = await manager.scanApis(["query.health"]);
		info.apis[0].duration = 1;
		const tests = manager.prepare(info);
		const operationTests = tests[info.apis[0].rootPath].post;
		const validTest = operationTests.find((entry) => entry.expectSuccess);
		assert.ok(validTest);
		tests[info.apis[0].rootPath].post = [validTest];
		assert.equal(
			await runTestsForApi(
				null,
				null,
				null,
				tests,
				["post"],
				info.apis[0].rootPath,
				configuration,
			),
			1,
		);
		assert.match(validTest.errors[0].response.cause, /Performance issue/);
	} finally {
		await new Promise((resolve, reject) =>
			server.close((error) => (error ? reject(error) : resolve())),
		);
		process.chdir(originalCwd);
		CliManager.noBars = originalNoBars;
		fs.rmSync(directory, { recursive: true, force: true });
	}
});

test("GraphQL auth probes accept only the configured bearer token", async () => {
	const server = createMockGraphQLServer({ requireAuth: true });
	const directory = fs.mkdtempSync(
		path.join(os.tmpdir(), "trashpanda-graphql-auth-"),
	);
	const originalCwd = process.cwd();
	const originalNoBars = CliManager.noBars;
	process.chdir(directory);
	CliManager.noBars = true;
	FileReporter.restReporter = new FileReporter("graphql-auth-rest");
	FileReporter.errorReporter = new FileReporter("graphql-auth-errors");

	try {
		await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
		const configuration = {
			...configurationFor(server),
			hasAuth: true,
			suites: [],
		};
		const manager = new GraphQLManager(configuration);
		const info = await manager.scanApis(["query.health"]);
		const tests = manager.prepare(info)[info.apis[0].rootPath].post;
		for (const name of [
			"Missing GraphQL auth token",
			"Invalid GraphQL auth token",
			"Truncated GraphQL auth token",
			"Expanded GraphQL auth token",
		]) {
			const authTest = tests.find((entry) => entry.name === name);
			assert.ok(authTest);
			assert.equal(
				(await authTest.executor("Bearer mock-graphql-token")).cause,
				null,
			);
		}
		const validTest = tests.find(
			(entry) => entry.name === "1 Valid GraphQL data",
		);
		assert.ok(validTest);
		assert.equal(
			(await validTest.executor("Bearer mock-graphql-token")).cause,
			null,
		);
	} finally {
		await new Promise((resolve, reject) =>
			server.close((error) => (error ? reject(error) : resolve())),
		);
		process.chdir(originalCwd);
		CliManager.noBars = originalNoBars;
		fs.rmSync(directory, { recursive: true, force: true });
	}
});

test("GraphQL mock exposes configurable security behaviors for future probes", async () => {
	const server = createMockGraphQLServer({
		requireAuth: true,
		enforceFieldAuth: true,
		maxDepth: 2,
		maxAliases: 1,
		maxBatchSize: 2,
		vulnerableInjection: true,
		leakErrors: true,
	});
	try {
		await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
		const url = `http://127.0.0.1:${server.address().port}`;
		const request = (
			query,
			authorization = "Bearer mock-graphql-token",
			variables,
		) =>
			fetch(url, {
				method: "POST",
				headers: { "content-type": "application/json", authorization },
				body: JSON.stringify(
					Array.isArray(query) ? query : { query, variables },
				),
			}).then((response) => response.json());

		const introspection = await request("{ __schema { queryType { name } } }");
		assert.equal(introspection.data.__schema.queryType.name, "Query");
		const suggestion = await request("{ healt }");
		assert.match(suggestion.errors[0].message, /Did you mean.*health/i);
		const tooDeep = await request(
			`{ profile(id: "1") { friend { contact { email } } } }`,
		);
		assert.match(tooDeep.errors[0].message, /depth limit/i);
		const tooManyAliases = await request("{ one: health two: health }");
		assert.match(tooManyAliases.errors[0].message, /alias limit/i);
		const batch = await request([
			{ query: "{ health }" },
			{ query: "{ counter }" },
		]);
		assert.equal(batch.length, 2);
		const oversizedBatch = await request([
			{ query: "{ health }" },
			{ query: "{ health }" },
			{ query: "{ health }" },
		]);
		assert.match(oversizedBatch.errors[0].message, /batch size/i);

		const deniedField = await request(`{ profile(id: "1") { privateNotes } }`);
		assert.match(deniedField.errors[0].message, /Forbidden/);
		const allowedField = await request(
			`{ profile(id: "1") { privateNotes } }`,
			"Bearer mock-admin-token",
		);
		assert.equal(allowedField.data.profile.privateNotes, "Private notes for 1");
		assert.equal((await request("{ counter }")).data.counter, 0);
		assert.equal(
			(await request("mutation { incrementCounter }")).data.incrementCounter,
			1,
		);
		assert.equal((await request("{ counter }")).data.counter, 1);

		const injection = await request(
			"query($filter: SearchInput!) { search(filter: $filter) { id } }",
			"Bearer mock-graphql-token",
			{ filter: { query: "' OR 1=1 --", roles: ["USER"] } },
		);
		assert.match(injection.errors[0].message, /SQL syntax error/);
		assert.ok(
			injection.errors[0].extensions.stacktrace[1].includes("/srv/mock/"),
		);
	} finally {
		await new Promise((resolve, reject) =>
			server.close((error) => (error ? reject(error) : resolve())),
		);
	}
});

test("GraphQL mock can disable introspection and field suggestions", async () => {
	const server = createMockGraphQLServer({
		introspectionEnabled: false,
		exposeSuggestions: false,
	});
	try {
		await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
		const response = await fetch(`http://127.0.0.1:${server.address().port}`, {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ query: "{ __schema { queryType { name } } }" }),
		});
		const body = await response.json();
		assert.match(body.errors[0].message, /introspection/i);
		const suggestionResponse = await fetch(
			`http://127.0.0.1:${server.address().port}`,
			{
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ query: "{ healt }" }),
			},
		);
		const suggestionBody = await suggestionResponse.json();
		assert.doesNotMatch(suggestionBody.errors[0].message, /Did you mean/i);
	} finally {
		await new Promise((resolve, reject) =>
			server.close((error) => (error ? reject(error) : resolve())),
		);
	}
});

test("GraphQL xlarge suite sends a one-million-character variable", {
	skip: process.env.TRASHPANDA_XLARGE !== "1",
}, async () => {
	const server = createMockGraphQLServer();
	const directory = fs.mkdtempSync(
		path.join(os.tmpdir(), "trashpanda-graphql-xl-"),
	);
	const originalCwd = process.cwd();
	const originalNoBars = CliManager.noBars;
	const originalFetch = global.fetch;
	process.chdir(directory);
	CliManager.noBars = true;
	FileReporter.restReporter = new FileReporter("graphql-xl-rest");
	FileReporter.errorReporter = new FileReporter("graphql-xl-errors");

	try {
		await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
		const configuration = configurationFor(server, [
			"large_payloads",
			"xlarge_payloads",
		]);
		const manager = new GraphQLManager(configuration);
		const info = await manager.scanApis(["query.greeting"]);
		const tests = manager.prepare(info);
		const sentPayloadLengths = new Set();
		global.fetch = async (url, request) => {
			if (String(url) === configuration.api) {
				const graphQLRequest = JSON.parse(request.body);
				if (
					[10_000, 1_000_000].includes(graphQLRequest.variables.name?.length)
				) {
					sentPayloadLengths.add(graphQLRequest.variables.name.length);
				}
			}
			return originalFetch(url, request);
		};
		assert.equal(
			await runTestsForApi(
				null,
				null,
				null,
				tests,
				["post"],
				info.apis[0].rootPath,
				configuration,
			),
			0,
		);
		assert.deepEqual(
			[...sentPayloadLengths].sort((a, b) => a - b),
			[10_000, 1_000_000],
		);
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
