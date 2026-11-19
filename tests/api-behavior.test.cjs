const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {
	ApiManager,
	assertBearerSecurity,
	assertSupportedRequestMediaTypes,
} = require("../dist/api-manager.js");
const {
	redactHeaders,
	shouldSendBody,
	rest,
} = require("../dist/utils/rest.js");
const { parseConfiguration } = require("../dist/utils/configurator.js");
const { runTestsForApi } = require("../dist/utils/test-runner.js");
const { getToken } = require("../dist/utils/rest-token.js");
const { resolveApiParameters } = require("../dist/utils/api.js");
const { checkMissingStatus } = require("../dist/utils/status-utils.js");
const {
	unfilterMinMax,
	unfilterMinMaxLength,
} = require("../dist/utils/data-builder.js");
const { CliManager } = require("../dist/utils/cli-manager.js");
const {
	inspectInjectionObservation,
} = require("../dist/tests/injection-observation.js");
const {
	inspectFilePathObservation,
} = require("../dist/tests/file-path-observation.js");
const {
	allStrings,
} = require("../dist/generators/utils/strings/all-strings.js");
const { TestSuites } = require("../dist/utils/configurator.js");
const http = require("node:http");
const {
	addRestAuthorizationTests,
} = require("../dist/tests/rest-authorization-tests.js");
const { addAuthTests } = require("../dist/tests/auth-tests.js");
const {
	inspectSecurityPosture,
} = require("../dist/tests/security-posture-observation.js");
const {
	inspectPlatformFingerprints,
} = require("../dist/tests/platform-fingerprint-observation.js");

test("API injection probes are opt-in, bounded, and report only heuristic error signatures", () => {
	const sqlProbe = { reasonOfInterest: "SQL Injection" };
	assert.match(
		inspectInjectionObservation(
			sqlProbe,
			"SQLSTATE[42000]: syntax error",
			true,
		),
		/informational heuristic, not proof/i,
	);
	assert.equal(
		inspectInjectionObservation(sqlProbe, "SQLSTATE[42000]", false),
		undefined,
	);
	assert.equal(
		inspectInjectionObservation(sqlProbe, "request accepted", true),
		undefined,
	);
	assert.equal(
		inspectInjectionObservation(
			{ reasonOfInterest: "ordinary input" },
			"SQLSTATE[42000]",
			true,
		),
		undefined,
	);

	const defaultValues = allStrings("value", undefined, undefined, []);
	assert.equal(
		defaultValues.some(
			({ reasonOfInterest }) => reasonOfInterest === "SQL Injection",
		),
		false,
	);
	const injectionValues = allStrings("value", undefined, undefined, [
		"rest_injection_errors",
	]);
	assert.deepEqual(
		new Set(
			injectionValues
				.filter(({ reasonOfInterest }) =>
					["SQL Injection", "NoSQL Injection", "Template Injection"].includes(
						reasonOfInterest,
					),
				)
				.map(({ reasonOfInterest }) => reasonOfInterest),
		),
		new Set(["SQL Injection", "NoSQL Injection", "Template Injection"]),
	);
	assert.equal(
		injectionValues.some(({ value }) => /DROP TABLE|EXEC\s+sp_/i.test(value)),
		false,
	);
});

test("REST file-path probes are opt-in and flag recognizable file disclosure", () => {
	const pathValues = allStrings("path", undefined, undefined, [
		TestSuites.rest_file_path,
	]).filter(
		({ reasonOfInterest }) => reasonOfInterest === "File path traversal",
	);
	assert.equal(pathValues.length, 6);
	assert.ok(pathValues.every(({ value }) => value.length <= 40));
	assert.equal(
		allStrings("path", undefined, undefined, []).some(
			({ reasonOfInterest }) => reasonOfInterest === "File path traversal",
		),
		false,
	);
	assert.equal(
		allStrings("description", undefined, undefined, [
			TestSuites.rest_file_path,
		]).some(
			({ reasonOfInterest }) => reasonOfInterest === "File path traversal",
		),
		false,
	);
	assert.match(
		inspectFilePathObservation(
			pathValues[0],
			"root:x:0:0:root:/root:/bin/bash",
			true,
		),
		/Unix passwd entry/,
	);
	assert.equal(
		inspectFilePathObservation(pathValues[0], "ordinary response", true),
		undefined,
	);
});

test("unsigned JWT probes run against protected read-only REST operations", async () => {
	const { FileReporter } = require("../dist/utils/file-reporter.js");
	const originalRestReporter = FileReporter.restReporter;
	const requests = [];
	const server = http.createServer((request, response) => {
		requests.push(request.headers.authorization);
		response.writeHead(401, { "content-type": "application/json" });
		response.end("{}");
	});
	try {
		await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
		const { port } = server.address();
		FileReporter.restReporter = { append: () => {} };
		const api = {
			path: "/resource",
			rootPath: "/resource",
			duration: 0,
			method: "GET",
			securityHeaders: ["Authorization"],
			possibleStatuses: ["200"],
			body: {},
			resolvedPathParameters: {},
			resolvedQueryParameters: {},
		};
		const body = {
			value: null,
			pathOfInterest: ".",
			reasonOfInterest: "no body",
			series: "Valid",
		};
		const tests = [];
		addAuthTests(
			0,
			tests,
			{
				api,
				validBodies: [body],
				validLargeBodies: [],
				invalidBodies: [],
				validQueryParameterVariations: [],
				invalidQueryParameterVariations: [],
				validPathParameterVariations: [],
				invalidPathParameterVariations: [],
			},
			{
				api: `http://127.0.0.1:${port}`,
				suites: [TestSuites.rest_jwt_unsigned],
			},
		);
		const probe = tests.find(({ name }) => name.includes("Unsigned JWT"));
		assert.ok(probe);
		const result = await probe.executor("");
		assert.equal(result.cause, null);
		assert.ok(
			requests[0].startsWith("Bearer eyJhbGciOiJub25lIiwidHlwIjoiSldUIn0."),
		);
		assert.ok(requests[0].endsWith("."));
	} finally {
		await new Promise((resolve) => server.close(resolve));
		FileReporter.restReporter = originalRestReporter;
	}
});

test("REST posture observations flag CORS, cache, and transport evidence without confirming vulnerabilities", () => {
	const origin = "https://trashpanda-probe.invalid";
	const api = {
		method: "GET",
		securityHeaders: ["Authorization"],
		requestHeaders: { Origin: origin },
	};
	const response = {
		status: 200,
		responseHeaders: {
			"access-control-allow-origin": origin,
			"access-control-allow-credentials": "true",
			"cache-control": "public, max-age=60",
		},
	};
	const observations = inspectSecurityPosture(
		api,
		response,
		"http://api.test",
		true,
	);
	assert.match(observations.join(" "), /CORS response reflects/);
	assert.match(observations.join(" "), /permits caching/);
	assert.match(observations.join(" "), /cleartext HTTP/);
	assert.equal(
		inspectSecurityPosture(
			{ ...api, method: "POST" },
			response,
			"http://api.test",
			true,
		).length,
		0,
	);
	assert.equal(
		inspectSecurityPosture(api, response, "http://api.test", false).length,
		0,
	);
});

test("platform fingerprints use bounded response-header signatures and stay informational", () => {
	const response = {
		responseHeaders: {
			"X-Powered-By": "Express",
			"x-amzn-requestid": "request-id",
		},
	};
	const observations = inspectPlatformFingerprints(response, true);
	assert.equal(observations.length, 2);
	assert.match(observations.join(" "), /Express/);
	assert.match(observations.join(" "), /AWS API Gateway/);
	assert.deepEqual(inspectPlatformFingerprints(response, false), []);
	assert.deepEqual(
		inspectPlatformFingerprints({ responseHeaders: { server: "nginx" } }, true),
		[],
	);
});

test("REST authorization probes validate explicit access expectations for two users", async () => {
	const { FileReporter } = require("../dist/utils/file-reporter.js");
	const originalCwd = process.cwd();
	const originalRestReporter = FileReporter.restReporter;
	const directory = fs.mkdtempSync(
		path.join(os.tmpdir(), "trashpanda-auth-probe-"),
	);
	const requests = [];
	const server = http.createServer((request, response) => {
		if (request.url === "/login") {
			let body = "";
			request.on("data", (chunk) => {
				body += chunk;
			});
			request.on("end", () => {
				const { user } = JSON.parse(body);
				response.writeHead(200, { "content-type": "application/json" });
				response.end(JSON.stringify({ accessToken: user }));
			});
			return;
		}
		requests.push({
			url: request.url,
			authorization: request.headers.authorization,
		});
		const status = request.headers.authorization === "Bearer owner" ? 200 : 404;
		response.writeHead(status, { "content-type": "application/json" });
		response.end("{}");
	});
	try {
		await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
		process.chdir(directory);
		FileReporter.restReporter = new FileReporter("auth-probe");
		const { port } = server.address();
		const base = `http://127.0.0.1:${port}`;
		const configuration = {
			api: base,
			loginEndpoint: "/login",
			loginPayload: JSON.stringify({
				user: "{username}",
				password: "{password}",
			}),
			user: "",
			password: "",
			hasAuth: false,
			skip: [],
			match: [],
			suites: ["rest_authorization"],
			restAuthorizationUsers: [
				{ name: "owner", user: "owner", password: "secret-a" },
				{ name: "other", user: "other", password: "secret-b" },
			],
			restAuthorizationProbes: [
				{
					name: "other user cannot read owner record",
					path: "/records/{recordId}",
					method: "GET",
					pathParameters: { recordId: "17" },
					query: { view: "summary" },
					expectedUserA: "allow",
					expectedUserB: "reject",
				},
			],
		};
		const api = {
			path: "/records/{recordId}",
			method: "get",
			resolvedPathParameters: {},
			resolvedQueryParameters: {},
			securityHeaders: [],
			requestContentType: "application/json",
		};
		const tests = [];
		addRestAuthorizationTests(0, tests, api, configuration);
		assert.equal(tests.length, 1);
		const result = await tests[0].executor("");
		assert.equal(result.cause, null);
		assert.match(result.observation, /owner: HTTP 200; other: HTTP 404/);
		assert.deepEqual(
			requests
				.map(({ url, authorization }) => [url, authorization])
				.sort((first, second) => first[1].localeCompare(second[1])),
			[
				["/records/17?view=summary", "Bearer other"],
				["/records/17?view=summary", "Bearer owner"],
			],
		);
	} finally {
		await new Promise((resolve) => server.close(resolve));
		process.chdir(originalCwd);
		FileReporter.restReporter = originalRestReporter;
		fs.rmSync(directory, { recursive: true, force: true });
	}
});

test("request bodies preserve falsy JSON values and omit blanks", () => {
	for (const value of [false, 0, ""]) assert.equal(shouldSendBody(value), true);
	for (const value of [null, undefined, "OPTIONAL_BLANK"])
		assert.equal(shouldSendBody(value), false);
});

test("saved configurations clear the password", () => {
	const { configurationForSaving } = require("../dist/utils/configurator.js");
	const config = {
		swagger: "openapi.yaml",
		api: "https://api.example.com",
		user: "alice",
		password: "private-password",
		hasAuth: true,
		loginEndpoint: "/login",
		loginPayload: "{}",
		skip: [],
		match: [],
		suites: [],
		restAuthorizationUsers: [
			{ name: "owner", user: "alice", password: "secret-a" },
			{ name: "other", user: "bob", password: "secret-b" },
		],
	};
	const saved = configurationForSaving(config);
	assert.equal(saved.password, "");
	assert.equal(saved.restAuthorizationUsers, undefined);
	assert.doesNotMatch(JSON.stringify(saved), /secret-a|secret-b/);
	assert.equal(config.password, "private-password");
});

test("failure reports include the title and special response content", async () => {
	const { FileReporter } = require("../dist/report/file-reporter.js");
	const originalCwd = process.cwd();
	const directory = fs.mkdtempSync(
		path.join(os.tmpdir(), "trashpanda-report-"),
	);
	const api = {
		path: "/items",
		method: "GET",
		resolvedPathParameters: {},
		resolvedQueryParameters: {},
	};
	const testCase = {
		api,
		name: "invalid response",
		expectSuccess: true,
		executor: async () => {},
		errors: [],
	};
	const response = {
		cause: null,
		headers: { Authorization: "[REDACTED]" },
		body: { value: { input: "<tag> & 'quote'" } },
		url: "http://localhost/items",
		status: 500,
		statusText: "Bad <response>",
		responseText: "bad | response & details",
		responseHeaders: { "x-note": "<tag> | 'quote'" },
		duration: 12,
	};
	const errors = ["GET /items first", "GET /items second", "GET /items third"];
	testCase.errors.push(
		...errors.map((testName) => ({ testName, test: testCase, response })),
	);
	const cleanTest = {
		...testCase,
		name: "successful response",
		errors: [],
	};
	try {
		process.chdir(directory);
		await new FileReporter("sample").format({
			"/items": { GET: [testCase, cleanTest] },
		});
		const report = fs.readFileSync("trashpanda-sample-_items-0.adoc", "utf8");
		assert.deepEqual(report.match(/^=== \d+\/\d+ GET \/items \w+$/gm), [
			"=== 1/3 GET /items first",
			"=== 2/3 GET /items second",
			"=== 3/3 GET /items third",
		]);
		assert.match(report, /TrashPanda's Report for sample/);
		assert.ok(report.includes(String.raw`bad \| response & details`));
		assert.match(report, /GET \/items/);
		assert.ok(report.includes(String.raw`<tag> \| 'quote'`));
	} finally {
		process.chdir(originalCwd);
		fs.rmSync(directory, { recursive: true, force: true });
	}
});

test("configuration validation rejects malformed fields and non-HTTP URLs", () => {
	const valid = {
		swagger: "openapi.yaml",
		api: "https://example.com",
		user: "",
		password: "",
		hasAuth: false,
		loginEndpoint: "/login",
		loginPayload: '{"username":"{username}","password":"{password}"}',
		skip: [],
		match: [],
		suites: [],
	};
	assert.deepEqual(parseConfiguration(valid), valid);
	assert.throws(
		() =>
			parseConfiguration({
				...valid,
				suites: [TestSuites.rest_jwt_unsigned],
			}),
		/JWT bearer probes require configured authentication/,
	);
	assert.deepEqual(
		parseConfiguration({
			...valid,
			protocol: "graphql",
			swagger: "",
			schema: "schema.graphql",
		}),
		{
			...valid,
			protocol: "graphql",
			swagger: "",
			schema: "schema.graphql",
		},
	);
	assert.deepEqual(
		parseConfiguration({ ...valid, suites: ["rest_injection_errors"] }),
		{ ...valid, suites: ["rest_injection_errors"] },
	);
	assert.throws(
		() =>
			parseConfiguration({
				...valid,
				protocol: "graphql",
				swagger: "",
				schema: "schema.graphql",
				suites: ["rest_injection_errors"],
			}),
		/REST injection probes require protocol=rest/,
	);
	const restAuthorizationProbe = {
		name: "other user cannot read owner record",
		path: "/records/{recordId}",
		method: "GET",
		pathParameters: { recordId: "17" },
		query: { view: "summary" },
		expectedUserA: "allow",
		expectedUserB: "reject",
	};
	assert.deepEqual(
		parseConfiguration({
			...valid,
			suites: ["rest_authorization"],
			restAuthorizationProbes: [restAuthorizationProbe],
		}).restAuthorizationProbes,
		[restAuthorizationProbe],
	);
	assert.throws(
		() =>
			parseConfiguration({
				...valid,
				suites: ["rest_authorization"],
				restAuthorizationProbes: [
					{ ...restAuthorizationProbe, method: "POST" },
				],
			}),
		/Non-read-only REST authorization probes require explicit opt-in/,
	);
	assert.deepEqual(
		parseConfiguration({
			...valid,
			suites: ["rest_authorization"],
			restAuthorizationProbes: [{ ...restAuthorizationProbe, method: "POST" }],
			restAuthorizationMutationsEnabled: true,
		}).restAuthorizationMutationsEnabled,
		true,
	);
	assert.deepEqual(
		parseConfiguration({
			...valid,
			protocol: "graphql",
			swagger: "",
			introspectSchema: true,
		}),
		{
			...valid,
			protocol: "graphql",
			swagger: "",
			introspectSchema: true,
		},
	);
	const authorizationProbe = {
		name: "anonymous profile access",
		query: "query($id: ID!) { profile(id: $id) { id } }",
		variables: { id: "2" },
		identity: "anonymous",
		expected: "reject",
	};
	assert.deepEqual(
		parseConfiguration({
			...valid,
			protocol: "graphql",
			schema: "schema.graphql",
			hasAuth: true,
			suites: ["graphql_authorization"],
			graphqlAuthorizationProbes: [authorizationProbe],
		}),
		{
			...valid,
			protocol: "graphql",
			schema: "schema.graphql",
			hasAuth: true,
			suites: ["graphql_authorization"],
			graphqlAuthorizationProbes: [authorizationProbe],
		},
	);
	assert.throws(() =>
		parseConfiguration({
			...valid,
			protocol: "graphql",
			schema: "schema.graphql",
			suites: ["graphql_authorization"],
		}),
	);
	const mutationProbe = {
		name: "increment fixture counter",
		query: "mutation { incrementCounter }",
		verifyQuery: "query { counter }",
		identity: "configured",
		expected: "allow",
	};
	assert.deepEqual(
		parseConfiguration({
			...valid,
			protocol: "graphql",
			schema: "schema.graphql",
			hasAuth: true,
			suites: ["graphql_mutation_safety"],
			graphqlMutationsEnabled: true,
			graphqlMutationProbes: [mutationProbe],
		}),
		{
			...valid,
			protocol: "graphql",
			schema: "schema.graphql",
			hasAuth: true,
			suites: ["graphql_mutation_safety"],
			graphqlMutationsEnabled: true,
			graphqlMutationProbes: [mutationProbe],
		},
	);
	assert.throws(() => parseConfiguration({ ...valid, protocol: "graphql" }));
	assert.throws(() => parseConfiguration({ ...valid, skip: "not-an-array" }));
	assert.throws(() =>
		parseConfiguration({ ...valid, api: "file:///etc/passwd" }),
	);
});

test("oversized response bodies are rejected without buffering the full body", async () => {
	const originalFetch = global.fetch;
	global.fetch = async () =>
		new Response(
			new ReadableStream({
				start(controller) {
					controller.enqueue(new Uint8Array(10 * 1024 * 1024 + 1));
				},
			}),
		);
	try {
		const result = await rest(
			"http://localhost",
			null,
			{ method: "GET", path: "/items" },
			{ value: null },
		);
		assert.match(result.statusText, /exceeds 10 MiB/);
	} finally {
		global.fetch = originalFetch;
	}
});

test("GET failures keep all retries and use increasing delays", async () => {
	const originalFetch = global.fetch;
	const originalSleep = require("../dist/utils/test-runner.js").sleep;
	const originalWarn = CliManager.warn;
	const delays = [];
	let attempts = 0;
	global.fetch = async () => {
		attempts++;
		throw new Error("offline");
	};
	require("../dist/utils/test-runner.js").sleep = async (delay) => {
		delays.push(delay);
	};
	CliManager.warn = () => {};
	try {
		const result = await rest(
			"http://localhost",
			null,
			{ method: "GET", path: "/items" },
			{ value: null },
		);
		assert.equal(attempts, 30);
		assert.deepEqual(
			delays,
			Array.from({ length: 29 }, (_, i) => 200 + i * 100),
		);
		assert.equal(result.status, -1);
		assert.equal(result.responseText, "No response");
	} finally {
		global.fetch = originalFetch;
		require("../dist/utils/test-runner.js").sleep = originalSleep;
		CliManager.warn = originalWarn;
	}
});

test("authorization is redacted in exported request headers", () => {
	assert.deepEqual(
		redactHeaders({
			Authorization: "Bearer secret",
			accept: "application/json",
		}),
		{
			Authorization: "[REDACTED]",
			accept: "application/json",
		},
	);
});

test("response contracts validate JSON bodies and declared media types", () => {
	const {
		prepareResponseContracts,
		checkResponseContract,
	} = require("../dist/tests/response-contract-checker.js");
	const refs = { get: () => ({}) };
	const responseContracts = prepareResponseContracts(
		{
			200: {
				content: {
					"application/json": {
						schema: {
							type: "object",
							required: ["id"],
							properties: { id: { type: "integer" } },
						},
					},
				},
			},
		},
		refs,
	);
	const api = { responseContracts };
	const response = (
		responseText,
		contentType = "application/json; charset=utf-8",
	) => ({
		status: 200,
		responseText,
		responseHeaders: { "content-type": contentType },
	});
	assert.equal(checkResponseContract(api, response('{"id":1}')), null);
	assert.match(
		checkResponseContract(api, response('{"id":"1"}')),
		/does not match schema/,
	);
	assert.match(checkResponseContract(api, response("{")), /Malformed JSON/);
	assert.match(
		checkResponseContract(api, response("{}", "text/plain")),
		/content type/,
	);
	const referencedContracts = prepareResponseContracts(
		{
			"2XX": {
				content: {
					"application/json": {
						schema: { $ref: "#/components/schemas/Count" },
					},
				},
			},
		},
		{ get: () => ({ type: "integer" }) },
	);
	const referencedApi = { responseContracts: referencedContracts };
	assert.equal(
		checkResponseContract(referencedApi, { ...response("3"), status: 201 }),
		null,
	);
	assert.match(
		checkResponseContract(referencedApi, { ...response('"3"'), status: 201 }),
		/does not match schema/,
	);
	const recursiveContracts = prepareResponseContracts(
		{
			200: {
				content: {
					"application/json": {
						schema: { $ref: "#/components/schemas/Node" },
					},
				},
			},
		},
		{
			get: () => ({
				type: "object",
				properties: {
					value: { type: "string" },
					next: { $ref: "#/components/schemas/Node" },
				},
			}),
		},
	);
	const recursiveApi = { responseContracts: recursiveContracts };
	assert.equal(
		checkResponseContract(
			recursiveApi,
			response('{"value":"a","next":{"value":"b"}}'),
		),
		null,
	);
	assert.match(
		checkResponseContract(recursiveApi, response('{"next":{"value":1}}')),
		/does not match schema/,
	);
});

test("response contract failures reach the normal failure reporter", async () => {
	const { checkValidation } = require("../dist/tests/check-validation.js");
	const { FileReporter } = require("../dist/utils/file-reporter.js");
	const originalFetch = global.fetch;
	const originalRestReporter = FileReporter.restReporter;
	const originalErrorReporter = FileReporter.errorReporter;
	global.fetch = async () => Response.json({ id: "not-an-integer" });
	FileReporter.restReporter = { append: () => {} };
	FileReporter.errorReporter = { append: () => {} };
	try {
		const result = await checkValidation(
			{
				path: "/records",
				rootPath: "/records",
				method: "GET",
				securityHeaders: [],
				possibleStatuses: ["200"],
				responseContracts: {
					200: {
						content: {
							"application/json": {
								schema: {
									type: "object",
									properties: { id: { type: "integer" } },
								},
							},
						},
					},
				},
			},
			"",
			true,
			{
				value: null,
				pathOfInterest: ".",
				reasonOfInterest: "none",
				series: "valid",
			},
			{ api: "http://localhost", suites: [] },
		);
		assert.match(result.cause, /Response body does not match schema/);
	} finally {
		global.fetch = originalFetch;
		FileReporter.restReporter = originalRestReporter;
		FileReporter.errorReporter = originalErrorReporter;
	}
});

test("response headers and method behavior enforce Location and Allow contracts", () => {
	const {
		checkMethodBehavior,
		prepareResponseContracts,
		checkResponseContract,
	} = require("../dist/tests/response-contract-checker.js");
	const makeResponse = (status, responseHeaders = {}, responseText = "") => ({
		status,
		responseHeaders,
		responseText,
	});
	assert.match(
		checkMethodBehavior({ method: "GET" }, makeResponse(302)),
		/missing Location/,
	);
	assert.equal(
		checkMethodBehavior(
			{ method: "GET" },
			makeResponse(302, { location: "/next" }),
		),
		null,
	);
	assert.match(
		checkMethodBehavior(
			{ method: "GET" },
			makeResponse(302, { location: "http://[" }),
		),
		/invalid Location/,
	);
	assert.match(
		checkMethodBehavior({ method: "HEAD" }, makeResponse(200, {}, "body")),
		/must not include a body/,
	);
	assert.match(
		checkMethodBehavior({ method: "GET" }, makeResponse(405)),
		/missing the required Allow/,
	);
	assert.match(
		checkMethodBehavior(
			{ method: "GET", allowedMethods: ["GET", "HEAD", "POST"] },
			makeResponse(405, { allow: "GET, HEAD" }),
		),
		/omits documented methods: POST/,
	);
	assert.equal(
		checkMethodBehavior(
			{ method: "OPTIONS", allowedMethods: ["GET", "HEAD", "OPTIONS"] },
			makeResponse(204, { allow: "GET, HEAD, OPTIONS" }),
		),
		null,
	);
	const contracts = prepareResponseContracts(
		{
			201: {
				headers: {
					Location: { required: true, schema: { type: "string" } },
				},
			},
		},
		{ get: () => ({}) },
	);
	assert.match(
		checkResponseContract(
			{ method: "POST", responseContracts: contracts },
			makeResponse(201),
		),
		/Required response header Location is missing/,
	);
});

test("documented redirects are observed without following them", async () => {
	const { checkValidation } = require("../dist/tests/check-validation.js");
	const { FileReporter } = require("../dist/utils/file-reporter.js");
	const originalFetch = global.fetch;
	const originalRestReporter = FileReporter.restReporter;
	const originalErrorReporter = FileReporter.errorReporter;
	let config;
	global.fetch = async (_url, request) => {
		config = request;
		return new Response(null, { status: 302, headers: { location: "/next" } });
	};
	FileReporter.restReporter = { append: () => {} };
	FileReporter.errorReporter = { append: () => {} };
	try {
		const result = await checkValidation(
			{
				path: "/old",
				rootPath: "/old",
				method: "GET",
				possibleStatuses: ["302"],
				securityHeaders: [],
			},
			"",
			true,
			{
				value: null,
				pathOfInterest: ".",
				reasonOfInterest: "none",
				series: "valid",
			},
			{ api: "http://localhost", suites: [] },
		);
		assert.equal(config.redirect, "manual");
		assert.equal(result.status, 302);
		assert.equal(result.cause, null);
	} finally {
		global.fetch = originalFetch;
		FileReporter.restReporter = originalRestReporter;
		FileReporter.errorReporter = originalErrorReporter;
	}
});

test("malformed request suite generates a bounded set of raw-body probes", () => {
	const {
		addMalformedRequestTests,
	} = require("../dist/tests/malformed-request-tests.js");
	const { TestSuites } = require("../dist/utils/configurator.js");
	const parameters = {
		api: {
			path: "/records/{id}",
			rootPath: "/records/{id}",
			method: "POST",
			securityHeaders: [],
			body: { content: { "application/json": { schema: { type: "object" } } } },
		},
		validBodies: [{ value: { name: "ok" } }],
		validQueryParameterVariations: [],
		validPathParameterVariations: [
			{ parameter: { name: "id" }, values: [{ value: "item" }] },
		],
		invalidQueryParameterVariations: [],
		invalidPathParameterVariations: [],
	};
	const tests = [];
	assert.equal(
		addMalformedRequestTests(0, tests, parameters, {
			suites: [TestSuites.malformed_requests],
			api: "http://localhost",
		}),
		3,
	);
	assert.equal(tests.length, 3);
	assert.ok(
		tests.every(({ api, expectSuccess }) => !expectSuccess && api.rawBody),
	);
	assert.deepEqual(
		tests.map(({ api }) => api.requestContentType),
		[
			"application/json; charset=utf-8",
			"text/plain; charset=utf-8",
			"application/json; charset=utf-8",
		],
	);
	assert.equal(tests[0].api.path, "/records/item");
	const defaultTests = [];
	assert.equal(
		addMalformedRequestTests(0, defaultTests, parameters, {
			suites: [],
			api: "http://localhost",
		}),
		0,
	);
	assert.equal(defaultTests.length, 0);
});

test("415 is a valid rejection for malformed request probes", async () => {
	const { checkValidation } = require("../dist/tests/check-validation.js");
	const { FileReporter } = require("../dist/utils/file-reporter.js");
	const originalFetch = global.fetch;
	const originalRestReporter = FileReporter.restReporter;
	global.fetch = async () => new Response(null, { status: 415 });
	FileReporter.restReporter = { append: () => {} };
	try {
		const result = await checkValidation(
			{
				path: "/records",
				rootPath: "/records",
				method: "POST",
				securityHeaders: [],
				possibleStatuses: ["400", "415"],
			},
			"",
			false,
			{
				value: "{}",
				pathOfInterest: ".",
				reasonOfInterest: "wrong media type",
				series: "invalid",
			},
			{ api: "http://localhost", suites: [] },
		);
		assert.equal(result.cause, null);
	} finally {
		global.fetch = originalFetch;
		FileReporter.restReporter = originalRestReporter;
	}
});

test("malformed request failures are reported as server failures", async () => {
	const {
		addMalformedRequestTests,
	} = require("../dist/tests/malformed-request-tests.js");
	const { TestSuites } = require("../dist/utils/configurator.js");
	const { FileReporter } = require("../dist/utils/file-reporter.js");
	const originalFetch = global.fetch;
	const originalRestReporter = FileReporter.restReporter;
	const originalErrorReporter = FileReporter.errorReporter;
	FileReporter.restReporter = { append: () => {} };
	FileReporter.errorReporter = { append: () => {} };
	global.fetch = async () =>
		Response.json({ error: "unhandled" }, { status: 500 });
	const tests = [];
	const api = {
		path: "/records",
		rootPath: "/records",
		method: "POST",
		securityHeaders: [],
		body: { content: { "application/json": { schema: { type: "object" } } } },
	};
	try {
		addMalformedRequestTests(
			0,
			tests,
			{
				api,
				validBodies: [],
				validQueryParameterVariations: [],
				validPathParameterVariations: [],
				invalidQueryParameterVariations: [],
				invalidPathParameterVariations: [],
			},
			{ suites: [TestSuites.malformed_requests], api: "http://localhost" },
		);
		assert.equal((await tests[0].executor("")).cause, "Server crash");
	} finally {
		global.fetch = originalFetch;
		FileReporter.restReporter = originalRestReporter;
		FileReporter.errorReporter = originalErrorReporter;
	}
});

test("raw malformed requests preserve body bytes and content type", async () => {
	const originalFetch = global.fetch;
	const { FileReporter } = require("../dist/utils/file-reporter.js");
	const originalReporter = FileReporter.restReporter;
	let request;
	FileReporter.restReporter = { append: () => {} };
	global.fetch = async (url, config) => {
		request = { url, config };
		return Response.json({ accepted: true });
	};
	try {
		const api = {
			path: "/records",
			method: "POST",
			requestContentType: "text/plain",
			rawBody: true,
		};
		await rest("http://localhost", null, api, { value: "{invalid" });
		assert.equal(request.config.body, "{invalid");
		assert.equal(request.config.headers["content-type"], "text/plain");
		assert.equal(request.config.redirect, "manual");
	} finally {
		global.fetch = originalFetch;
		FileReporter.restReporter = originalReporter;
	}
});

test("non-JSON-only request bodies are rejected with an explicit message", () => {
	assert.throws(
		() =>
			assertSupportedRequestMediaTypes(
				{ "multipart/form-data": {} },
				"POST /upload",
			),
		/only application.*supported/,
	);
	assert.doesNotThrow(() =>
		assertSupportedRequestMediaTypes({ "application/json": {} }, "POST /data"),
	);
});

test("login token request substitutes credentials and enforces a 30-second timeout", async () => {
	const originalFetch = global.fetch;
	const originalTimeout = AbortSignal.timeout;
	let request;
	let timeout;
	global.fetch = async (url, config) => {
		request = { url, config };
		return Response.json({ accessToken: "token-value" });
	};
	AbortSignal.timeout = (milliseconds) => {
		timeout = milliseconds;
		return new AbortController().signal;
	};
	try {
		assert.equal(
			await getToken({
				api: "https://example.com",
				loginEndpoint: "/login",
				loginPayload: '{"user":"{username}","password":"{password}"}',
				user: "alice",
				password: "secret",
			}),
			"Bearer token-value",
		);
		assert.equal(request.url, "https://example.com/login");
		assert.equal(request.config.body, '{"user":"alice","password":"secret"}');
		assert.equal(timeout, 30_000);
		assert.equal(request.config.signal.aborted, false);
	} finally {
		global.fetch = originalFetch;
		AbortSignal.timeout = originalTimeout;
	}
});

test("login token errors distinguish 4xx and retry transient failures", async () => {
	const originalFetch = global.fetch;
	const tokenModule = require("../dist/utils/test-runner.js");
	const originalSleep = tokenModule.sleep;
	const originalError = CliManager.error;
	let attempts = 0;
	const delays = [];
	CliManager.error = () => {};
	tokenModule.sleep = async (delay) => delays.push(delay);
	global.fetch = async () => {
		attempts++;
		if (attempts === 1) return new Response("", { status: 401 });
		return Response.json({ accessToken: "ok" });
	};
	try {
		await assert.rejects(
			getToken({
				api: "https://example.com",
				loginEndpoint: "/login",
				loginPayload: "",
				user: "",
				password: "",
			}),
			/Login failed with HTTP 401/,
		);
		assert.equal(attempts, 1);
		attempts = 0;
		global.fetch = async () => {
			attempts++;
			if (attempts < 3) throw new Error("network down");
			return Response.json({ accessToken: "ok" });
		};
		assert.equal(
			await getToken({
				api: "https://example.com",
				loginEndpoint: "/login",
				loginPayload: "",
				user: "",
				password: "",
			}),
			"Bearer ok",
		);
		assert.equal(attempts, 3);
		assert.deepEqual(delays, [500, 500]);
	} finally {
		global.fetch = originalFetch;
		tokenModule.sleep = originalSleep;
		CliManager.error = originalError;
	}
});

test("login token rejects malformed or tokenless responses after retries", async () => {
	const originalFetch = global.fetch;
	const tokenModule = require("../dist/utils/test-runner.js");
	const originalSleep = tokenModule.sleep;
	const originalError = CliManager.error;
	let attempts = 0;
	CliManager.error = () => {};
	tokenModule.sleep = async () => {};
	global.fetch = async () => {
		attempts++;
		return Response.json({});
	};
	try {
		await assert.rejects(
			getToken({
				api: "https://example.com",
				loginEndpoint: "/login",
				loginPayload: "",
				user: "",
				password: "",
			}),
			/Could not get auth token/,
		);
		assert.equal(attempts, 3);
	} finally {
		global.fetch = originalFetch;
		tokenModule.sleep = originalSleep;
		CliManager.error = originalError;
	}
});

test("unauthenticated test runs do not request a login token", async () => {
	const originalFetch = global.fetch;
	const originalLog = CliManager.log;
	global.fetch = async () => {
		throw new Error("unexpected login request");
	};
	CliManager.log = () => {};
	try {
		await runTestsForApi(
			null,
			null,
			null,
			{ "/items": { GET: [] } },
			[],
			"/items",
			{
				hasAuth: false,
				suites: [],
				api: "http://localhost",
			},
		);
	} finally {
		global.fetch = originalFetch;
		CliManager.log = originalLog;
	}
});

test("test runner reports the maximum request duration", async () => {
	const originalLog = CliManager.log;
	const messages = [];
	CliManager.log = (message) => messages.push(String(message));
	const result = (duration) => ({
		duration,
		cause: null,
		headers: {},
		body: { value: null },
		url: "http://localhost/items",
		status: 200,
		statusText: "OK",
		responseText: "",
		responseHeaders: {},
	});
	try {
		await runTestsForApi(
			null,
			null,
			null,
			{
				"/items": {
					GET: [
						{ executor: async () => result(4000), errors: [] },
						{ executor: async () => result(2000), errors: [] },
					],
				},
			},
			["GET"],
			"/items",
			{ hasAuth: false, suites: [], api: "http://localhost" },
		);
	} finally {
		CliManager.log = originalLog;
	}
	assert.ok(messages.some((message) => message.includes("4000")));
});

test("repeated failure causes are warned after their first occurrence", async () => {
	const originalWarn = CliManager.warn;
	const warnings = [];
	CliManager.warn = (message) => warnings.push(String(message));
	const failedResponse = {
		duration: 1,
		cause: "same failure",
		headers: {},
		body: { value: null },
		url: "http://localhost/items",
		status: 500,
		statusText: "Error",
		responseText: "",
		responseHeaders: {},
	};
	const testCase = {
		api: { path: "/items", method: "GET", securityHeaders: [] },
		name: "failure",
		expectSuccess: true,
		errors: [],
		executor: async () => failedResponse,
	};
	try {
		await runTestsForApi(
			null,
			null,
			null,
			{ "/items": { GET: [testCase, { ...testCase, errors: [] }] } },
			["GET"],
			"/items",
			{
				hasAuth: false,
				suites: [],
				api: "http://localhost",
			},
		);
	} finally {
		CliManager.warn = originalWarn;
	}
	assert.equal(warnings.length, 1);
});

test("numeric generation includes exact bounds and adjacent invalid values", () => {
	const { makeValidValues } = require("../dist/generators/valid-generator.js");
	const {
		makeInvalidValues,
	} = require("../dist/generators/invalid-generator.js");
	const {
		ParameterLocation,
	} = require("../dist/generators/generator-configuration.js");
	const parameter = {
		name: "count",
		schema: { type: "integer", minimum: 1, maximum: 10 },
	};
	const configuration = {
		parameterLocation: ParameterLocation.Body,
		refs: {},
		suites: [],
	};
	const valid = makeValidValues(parameter, configuration, 0).map(
		({ value }) => value,
	);
	const invalid = makeInvalidValues(parameter, configuration, 0).map(
		({ value }) => value,
	);
	assert.ok(valid.includes(1));
	assert.ok(valid.includes(10));
	assert.ok(invalid.includes(0));
	assert.ok(invalid.includes(11));
});

test("large payload suites add bounded valid and invalid string cases", () => {
	const { makeValidValues } = require("../dist/generators/valid-generator.js");
	const {
		generateInvalidBodies,
	} = require("../dist/generators/invalid-generator.js");
	const {
		ParameterLocation,
	} = require("../dist/generators/generator-configuration.js");
	const { TestSuites } = require("../dist/utils/configurator.js");
	const base = {
		parameterLocation: ParameterLocation.Body,
		refs: {},
		suites: [],
	};
	const lengths = (suites, schema = { type: "string" }) =>
		makeValidValues({ name: "payload", schema }, { ...base, suites }, 0).map(
			({ value }) => (typeof value === "string" ? value.length : 0),
		);
	const ordinaryLengths = lengths([]);
	assert.ok(!ordinaryLengths.includes(10_000));
	assert.ok(!ordinaryLengths.includes(1_000_000));
	assert.ok(lengths([TestSuites.large_payloads]).includes(10_000));
	assert.ok(!lengths([TestSuites.large_payloads]).includes(1_000_000));
	assert.ok(lengths([TestSuites.xlarge_payloads]).includes(1_000_000));
	const invalidLarge = generateInvalidBodies(
		{ content: { "application/json": { type: "string", maxLength: 100 } } },
		{ get: () => ({}) },
		[TestSuites.large_payloads],
	);
	assert.ok(
		invalidLarge.some(
			({ value }) => typeof value === "string" && value.length === 10_000,
		),
	);
});

test("string patterns split valid and invalid generated values", () => {
	const { makeValidValues } = require("../dist/generators/valid-generator.js");
	const {
		makeInvalidValues,
	} = require("../dist/generators/invalid-generator.js");
	const {
		ParameterLocation,
	} = require("../dist/generators/generator-configuration.js");
	const parameter = {
		name: "slug",
		schema: { type: "string", pattern: "^[a-z]+$" },
	};
	const configuration = {
		parameterLocation: ParameterLocation.Body,
		refs: {},
		suites: [],
	};
	const valid = makeValidValues(parameter, configuration, 0).map(
		({ value }) => value,
	);
	const invalid = makeInvalidValues(parameter, configuration, 0).map(
		({ value }) => value,
	);
	assert.ok(valid.length > 0);
	assert.ok(
		valid.every((value) => new RegExp(parameter.schema.pattern).test(value)),
	);
	assert.ok(
		invalid.some(
			(value) =>
				typeof value === "string" &&
				!new RegExp(parameter.schema.pattern).test(value),
		),
	);
});

test("nullable and non-nullable schemas generate null in the right set", () => {
	const { makeValidValues } = require("../dist/generators/valid-generator.js");
	const {
		makeInvalidValues,
	} = require("../dist/generators/invalid-generator.js");
	const {
		ParameterLocation,
	} = require("../dist/generators/generator-configuration.js");
	const configuration = {
		parameterLocation: ParameterLocation.Body,
		refs: {},
		suites: [],
	};
	const values = (nullable) => ({
		valid: makeValidValues(
			{ name: "value", schema: { type: "string", nullable } },
			configuration,
			0,
		),
		invalid: makeInvalidValues(
			{ name: "value", schema: { type: "string", nullable } },
			configuration,
			0,
		),
	});
	const nullableValues = values(true);
	assert.ok(nullableValues.valid.some(({ value }) => value === null));
	assert.ok(!nullableValues.invalid.some(({ value }) => value === null));
	const requiredValues = values(false);
	assert.ok(!requiredValues.valid.some(({ value }) => value === null));
	assert.ok(requiredValues.invalid.some(({ value }) => value === null));
});

test("array generation covers exact min/max lengths and adjacent invalid lengths", () => {
	const {
		ArrayDataGenerator,
	} = require("../dist/generators/type/array-data-generator.js");
	const generator = new ArrayDataGenerator();
	const properties = {
		parameter: {
			name: "tags",
			schema: {
				type: "array",
				minItems: 2,
				maxItems: 3,
				items: { type: "string", enum: ["x"] },
			},
		},
		config: { parameterLocation: "Body", refs: {}, suites: [] },
		refs: {},
		depth: 0,
		suites: [],
	};
	const lengths = (values) => values.map(({ value }) => value.length);
	assert.ok(lengths(generator.makeValid(properties)).includes(2));
	assert.ok(lengths(generator.makeValid(properties)).includes(3));
	assert.ok(lengths(generator.makeInvalid(properties)).includes(1));
	assert.ok(lengths(generator.makeInvalid(properties)).includes(4));
});

test("additionalProperties generates valid values and rejection cases", () => {
	const {
		ObjectDataGenerator,
	} = require("../dist/generators/type/object-data-generator.js");
	const generator = new ObjectDataGenerator();
	const properties = (additionalProperties) => ({
		parameter: {
			name: "record",
			schema: {
				type: "object",
				properties: { name: { type: "string", enum: ["x"] } },
				additionalProperties,
			},
		},
		config: { parameterLocation: "Body", refs: {}, suites: [] },
		refs: {},
		depth: 0,
		suites: [],
	});
	assert.ok(
		generator
			.makeValid(properties(true))
			.some(({ value }) => Object.keys(value).length > 1),
	);
	assert.ok(
		generator
			.makeInvalid(properties(false))
			.some(({ value }) => Object.keys(value).length > 1),
	);
	const schemaProperties = {
		parameter: {
			name: "record",
			schema: {
				type: "object",
				properties: {},
				propertyNames: { type: "string", enum: ["extra"] },
				additionalProperties: { type: "string", enum: ["allowed"] },
			},
		},
		config: { parameterLocation: "Body", refs: {}, suites: [] },
		refs: {},
		depth: 0,
		suites: [],
	};
	assert.ok(
		generator
			.makeValid(schemaProperties)
			.some(({ value }) => value.extra === "allowed"),
	);
	assert.ok(
		generator
			.makeInvalid(schemaProperties)
			.some(
				({ value }) =>
					Object.hasOwn(value, "extra") && value.extra !== "allowed",
			),
	);
});

test("enum rejection uses JSON value types rather than string coercion", () => {
	const {
		makeInvalidValues,
	} = require("../dist/generators/invalid-generator.js");
	const {
		ParameterLocation,
	} = require("../dist/generators/generator-configuration.js");
	const invalid = makeInvalidValues(
		{ name: "value", schema: { type: "string", enum: ["12"] } },
		{ parameterLocation: ParameterLocation.Body, refs: {}, suites: [] },
		0,
	);
	assert.ok(invalid.some(({ value }) => value === 12));
});

test("date-time generator honors schema length bounds", () => {
	const {
		StringDateTimeDataGenerator,
	} = require("../dist/generators/type/string-date-time-data-generator.js");
	const generator = new StringDateTimeDataGenerator();
	const properties = {
		parameter: {
			name: "createdAt",
			schema: { type: "string", format: "date-time", minLength: 25 },
		},
		config: { parameterLocation: "Body", refs: {}, suites: [] },
		refs: {},
		depth: 0,
		suites: [],
	};
	assert.deepEqual(generator.makeValid(properties), []);
	assert.ok(
		generator
			.makeInvalid(properties)
			.some(({ value }) => typeof value === "string" && value.length < 25),
	);
});

test("bounded schemas retain invalid values below and above their limits", () => {
	const values = [0, 1, 5, 10, 11].map((value) => ({ value }));
	assert.deepEqual(
		unfilterMinMax(values, 1, 10).map(({ value }) => value),
		[0, 11],
	);
	const strings = ["x", "xx", "xxxxx", "xxxxxxxxxxx"].map((value) => ({
		value,
	}));
	assert.deepEqual(
		unfilterMinMaxLength(strings, 2, 10, false).map(({ value }) => value),
		["x", "xxxxxxxxxxx"],
	);
});

test("missing-body cases are produced for falsy valid body values", () => {
	const {
		addInvalidDataTests,
	} = require("../dist/tests/invalid-data-tests.js");
	const parameters = {
		api: { path: "/data", method: "POST", securityHeaders: [] },
		validBodies: [
			{
				value: false,
				reasonOfInterest: "boolean",
				pathOfInterest: ".",
				series: "valid",
			},
		],
		validQueryParameterVariations: [],
		invalidQueryParameterVariations: [],
		validPathParameterVariations: [],
		invalidPathParameterVariations: [],
	};
	const tests = [];
	addInvalidDataTests(0, tests, parameters, { suites: [] });
	assert.ok(tests.some(({ name }) => name.includes("missing body")));
});

test("required query parameters get an explicit missing-value test", () => {
	const {
		addInvalidDataTests,
	} = require("../dist/tests/invalid-data-tests.js");
	const queryParameter = {
		parameter: { name: "value", required: true },
		values: [{ value: 1 }],
	};
	const parameters = {
		api: { path: "/required", method: "get", securityHeaders: [] },
		validBodies: [
			{
				value: null,
				reasonOfInterest: "no body",
				pathOfInterest: ".",
				series: "valid",
			},
		],
		validQueryParameterVariations: [queryParameter],
		invalidQueryParameterVariations: [queryParameter],
		validPathParameterVariations: [],
		invalidPathParameterVariations: [],
	};
	const tests = [];
	addInvalidDataTests(0, tests, parameters, { suites: [] });
	assert.ok(
		tests.some(({ name }) =>
			name.includes("Missing required query parameter value"),
		),
	);
});

test("path substitution is preserved when query parameters are added", () => {
	const api = { path: "/items/{id}", rootPath: "/items/{id}", method: "GET" };
	const pathParameter = { parameter: { name: "id" }, values: [{ value: 7 }] };
	const queryParameter = {
		parameter: { name: "tag" },
		values: [{ value: "blue" }],
	};
	assert.equal(
		resolveApiParameters(api, [queryParameter], [pathParameter], 0).path,
		"/items/7?tag=blue",
	);
});

test("query parameter styles serialize objects and delimited arrays", () => {
	const api = { path: "/items", rootPath: "/items", method: "GET" };
	const resolveQuery = (name, style, explode, value) =>
		resolveApiParameters(
			api,
			[{ parameter: { name, style, explode }, values: [{ value }] }],
			[],
			0,
		).path;
	assert.equal(
		resolveQuery("filter", "deepObject", true, { color: "blue" }),
		"/items?filter%5Bcolor%5D=blue",
	);
	assert.equal(
		resolveQuery("tags", "spaceDelimited", false, ["red", "blue"]),
		"/items?tags=red+blue",
	);
	assert.equal(
		resolveQuery("tags", "pipeDelimited", false, ["red", "blue"]),
		"/items?tags=red%7Cblue",
	);
	assert.equal(
		resolveQuery("filter", "form", false, { color: "blue" }),
		"/items?filter=color%2Cblue",
	);
});

test("path parameter values are encoded as individual URL segments", () => {
	const api = { path: "/items/{id}", rootPath: "/items/{id}", method: "GET" };
	const parameter = {
		parameter: { name: "id" },
		values: [{ value: "a/b ?" }],
	};
	assert.equal(
		resolveApiParameters(api, [], [parameter], 0).path,
		"/items/a%2Fb%20%3F",
	);
});

test("empty parameter value lists do not create invalid API parameters", () => {
	const api = { path: "/items/{id}", rootPath: "/items/{id}", method: "GET" };
	assert.equal(
		resolveApiParameters(
			api,
			[],
			[{ parameter: { name: "id" }, values: [] }],
			0,
		),
		null,
	);
});

test("query arrays follow OpenAPI form/explode defaults", () => {
	const api = { path: "/items", rootPath: "/items", method: "GET" };
	const query = {
		parameter: { name: "tag", schema: { type: "array" } },
		values: [{ value: ["red", "blue"] }],
	};
	assert.equal(
		resolveApiParameters(api, [query], [], 0).path,
		"/items?tag=red&tag=blue",
	);
});

test("status checks recognize exact, wildcard, and default response codes", () => {
	const statuses = ["200", "2XX"];
	assert.equal(checkMissingStatus(statuses, 204, ["statuses"]), false);
	assert.equal(checkMissingStatus(["default"], 418, ["statuses"]), false);
	assert.equal(checkMissingStatus(statuses, 404, ["statuses"]), true);
});

test("unsupported security schemes fail clearly", () => {
	assert.throws(
		() =>
			assertBearerSecurity(
				[{ apiKey: [] }],
				{
					apiKey: { type: "apiKey", in: "header", name: "X-API-Key" },
				},
				"GET /items",
			),
		/only HTTP bearer and OAuth2 are supported/,
	);
	assert.doesNotThrow(() =>
		assertBearerSecurity(
			[{ bearer: [] }],
			{
				bearer: { type: "http", scheme: "bearer" },
			},
			"GET /items",
		),
	);
	assert.doesNotThrow(() =>
		assertBearerSecurity(
			[{ oauth: ["read"] }],
			{
				oauth: {
					type: "oauth2",
					flows: {
						clientCredentials: {
							tokenUrl: "https://example.invalid/token",
							scopes: { read: "Read data" },
						},
					},
				},
			},
			"GET /items",
		),
	);
	assert.throws(
		() =>
			assertBearerSecurity(
				[{ oauth: ["unknown"] }],
				{
					oauth: {
						type: "oauth2",
						flows: {
							clientCredentials: {
								tokenUrl: "https://example.invalid/token",
								scopes: { read: "Read data" },
							},
						},
					},
				},
				"GET /items",
			),
		/Undeclared OAuth2 scope unknown/,
	);
});

test("configured skips take precedence over positional endpoint matches", () => {
	const manager = new ApiManager({ skip: ["/private"], match: [], suites: [] });
	assert.equal(manager.apiMatch("/private/users", ["/private"]), false);
	assert.equal(manager.apiMatch("/public/users", ["/users"]), true);
});
