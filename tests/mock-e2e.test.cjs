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

test("generated tests pass valid cases and detect a deliberate server error", async () => {
	const server = createMockRestServer();
	const directory = fs.mkdtempSync(path.join(os.tmpdir(), "trashpanda-e2e-"));
	const originalCwd = process.cwd();
	const originalNoBars = CliManager.noBars;
	process.chdir(directory);
	CliManager.noBars = true;
	FileReporter.restReporter = new FileReporter("rest");
	FileReporter.errorReporter = new FileReporter("errors");

	try {
		await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
		const address = server.address();
		const largeQueryResponse = await fetch(
			`http://127.0.0.1:${address.port}/items/1?tag=${"x".repeat(20_000)}`,
		);
		assert.equal(largeQueryResponse.status, 200);

		const configuration = {
			swagger: path.resolve(__dirname, "../mock/openapi.yaml"),
			api: `http://127.0.0.1:${address.port}`,
			hasAuth: false,
			suites: ["statuses"],
			skip: [],
			match: [],
		};
		const manager = new ApiManager(configuration);
		const apiInfo = await manager.scanApis([]);
		const tests = manager.prepare(apiInfo);
		const generatedItemTests = tests["/items/{itemId}"].get.filter((test) =>
			test.name.includes("Valid token, valid data"),
		);
		const shortestItemTest = generatedItemTests
			.filter((test) => test.api.path.includes("tag="))
			.sort((a, b) => a.api.path.length - b.api.path.length)[0];
		assert.ok(
			tests["/parameters/required"].get.some((test) =>
				test.name.includes("Missing required query parameter value"),
			),
		);
		for (const api of [
			"/number/minimum",
			"/number/maximum",
			"/number/bounds",
			"/string/minimum",
			"/string/maximum",
			"/string/bounds",
		]) {
			const method =
				api.startsWith("/number") || api.startsWith("/string") ? "post" : "get";
			assert.ok(
				tests[api][method].some((generatedTest) =>
					generatedTest.name.includes("invalid body"),
				),
			);
		}
		assert.ok(shortestItemTest);
		assert.ok(!shortestItemTest.api.path.includes("{itemId}"));
		assert.ok(shortestItemTest.api.resolvedPathParameters.itemId);
		assert.ok(
			Array.isArray(shortestItemTest.api.resolvedQueryParameters.tag.value),
		);
		const selectedItemTests = generatedItemTests
			.filter(
				(generatedTest) =>
					generatedTest.expectSuccess &&
					generatedTest.api.path.includes("tag="),
			)
			.slice(0, 5);
		const itemFailures = await runTestsForApi(
			null,
			null,
			null,
			{ ...tests, "/items/{itemId}": { get: selectedItemTests } },
			["get"],
			"/items/{itemId}",
			configuration,
		);
		assert.equal(itemFailures, 0);
		assert.ok(selectedItemTests.length > 0);

		let failures = 0;
		const baselineApis = new Set([
			"/undocumented-status",
			"/transport/reset",
			"/string/minimum",
			"/string/maximum",
			"/string/bounds",
			"/status/503",
			"/status/400",
			"/status/204",
			"/parameters/required-accepted",
			"/parameters/required",
			"/parameters/optional-rejected",
			"/parameters/optional",
			"/numbers",
			"/number/minimum",
			"/number/maximum",
			"/number/bounds",
			"/methods",
			"/health",
			"/broken",
		]);

		for (const [api, methods] of Object.entries(tests)) {
			if (!baselineApis.has(api)) continue;
			failures += await runTestsForApi(
				null,
				null,
				null,
				tests,
				Object.keys(methods),
				api,
				configuration,
			);
		}

		assert.ok(
			failures > 0,
			"deliberate contract violations should be detected",
		);
		const failurePaths = [
			...new Set(
				Object.values(tests)
					.flatMap((methods) => Object.values(methods).flat())
					.flatMap((generatedTest) =>
						generatedTest.errors.map((error) => error.test.api.rootPath),
					),
			),
		].sort();
		assert.deepEqual(failurePaths, [
			"/broken",
			"/parameters/optional-rejected",
			"/parameters/required-accepted",
			"/status/400",
			"/status/503",
			"/transport/reset",
			"/undocumented-status",
		]);
		const errors = fs.readFileSync("trashpanda-errors.txt", "utf8");
		assert.match(errors, /Server crash/);
		assert.match(errors, /Status 202 is not in API definition/);
		assert.match(errors, /cURL:/);
		assert.doesNotMatch(errors, /mock-password|mock-token/);
		const report = fs.readFileSync("trashpanda-rest.txt", "utf8");
		assert.match(report, /GET .*\/health/);
		assert.match(report, /HEADERS:[\s\S]*BODY:[\s\S]*RESPONSE:/);

		const authConfiguration = {
			...configuration,
			hasAuth: true,
			user: "mock-user",
			password: "mock-password",
			loginEndpoint: "/login",
			loginPayload: JSON.stringify({
				username: "{username}",
				password: "{password}",
			}),
		};
		const authManager = new ApiManager(authConfiguration);
		const authInfo = await authManager.scanApis([]);
		const protectedApi = authInfo.apis.find((api) => api.path === "/private");
		const authTests = authManager.prepare({
			...authInfo,
			apis: [protectedApi],
		});
		const authFailures = await runTestsForApi(
			null,
			null,
			null,
			authTests,
			["get"],
			"/private",
			authConfiguration,
		);
		assert.equal(authFailures, 0);
		assert.equal(authTests["/private"].get.length, 7);

		const globalSecurityConfiguration = {
			...authConfiguration,
			swagger: path.resolve(__dirname, "../mock/security-global-openapi.yaml"),
		};
		const globalSecurityManager = new ApiManager(globalSecurityConfiguration);
		const globalSecurityInfo = await globalSecurityManager.scanApis([]);
		const privateApi = globalSecurityInfo.apis.find(
			(api) => api.path === "/private",
		);
		const publicApi = globalSecurityInfo.apis.find(
			(api) => api.path === "/security/public",
		);
		assert.deepEqual(privateApi.securityHeaders, ["Authorization"]);
		assert.deepEqual(publicApi.securityHeaders, []);
		for (const securityApi of [privateApi, publicApi]) {
			const securityTests = globalSecurityManager.prepare({
				...globalSecurityInfo,
				apis: [securityApi],
			});
			assert.equal(
				await runTestsForApi(
					null,
					null,
					null,
					securityTests,
					["get"],
					securityApi.path,
					globalSecurityConfiguration,
				),
				0,
			);
		}

		const advancedConfiguration = {
			...configuration,
			suites: ["advanced_strings"],
		};
		const advancedManager = new ApiManager(advancedConfiguration);
		const advancedInfo = await advancedManager.scanApis([]);
		const advancedApi = advancedInfo.apis.find(
			(api) => api.path === "/strings/advanced",
		);
		const advancedTests = advancedManager.prepare({
			...advancedInfo,
			apis: [advancedApi],
		});
		const advancedCaseCount = advancedTests["/strings/advanced"].post.length;
		advancedTests["/strings/advanced"].post = advancedTests[
			"/strings/advanced"
		].post.slice(0, 4);
		const advancedFailures = await runTestsForApi(
			null,
			null,
			null,
			advancedTests,
			["post"],
			"/strings/advanced",
			advancedConfiguration,
		);
		assert.equal(advancedFailures, 0);
		assert.ok(advancedCaseCount > 20);
		assert.equal(advancedTests["/strings/advanced"].post.length, 4);

		const injectionConfiguration = {
			...configuration,
			suites: ["side_injection"],
		};
		const injectionManager = new ApiManager(injectionConfiguration);
		const injectionInfo = await injectionManager.scanApis([]);
		const injectionApi = injectionInfo.apis.find(
			(api) => api.path === "/strings/advanced",
		);
		const injectionTests = injectionManager.prepare({
			...injectionInfo,
			apis: [injectionApi],
		});
		const generatedInjectionCount =
			injectionTests["/strings/advanced"].post.length;
		injectionTests["/strings/advanced"].post = injectionTests[
			"/strings/advanced"
		].post.slice(8, 12);
		const injectionFailures = await runTestsForApi(
			null,
			null,
			null,
			injectionTests,
			["post"],
			"/strings/advanced",
			injectionConfiguration,
		);
		assert.ok(generatedInjectionCount > 20);
		assert.equal(injectionFailures, 0);
		assert.equal(injectionTests["/strings/advanced"].post.length, 4);

		const performanceConfiguration = {
			...configuration,
			suites: ["performance"],
		};
		const performanceManager = new ApiManager(performanceConfiguration);
		const performanceInfo = await performanceManager.scanApis([]);
		const performanceApi = performanceInfo.apis.find(
			(api) => api.path === "/performance/slow",
		);
		const performanceTests = performanceManager.prepare({
			...performanceInfo,
			apis: [performanceApi],
		});
		const performanceFailures = await runTestsForApi(
			null,
			null,
			null,
			performanceTests,
			["get"],
			"/performance/slow",
			performanceConfiguration,
		);
		assert.equal(performanceFailures, 1);
		assert.match(
			fs.readFileSync("trashpanda-errors.txt", "utf8"),
			/Performance issue/,
		);

		const methodManager = new ApiManager(configuration);
		const methodInfo = await methodManager.scanApis([]);
		const methodTests = methodManager.prepare({
			...methodInfo,
			apis: methodInfo.apis.filter((api) => api.path === "/methods"),
		});
		const supportedMethods = [
			"get",
			"put",
			"post",
			"delete",
			"options",
			"head",
			"patch",
		];
		const methodFailures = await runTestsForApi(
			null,
			null,
			null,
			methodTests,
			supportedMethods,
			"/methods",
			configuration,
		);
		assert.equal(methodFailures, 0);
		assert.deepEqual(
			Object.keys(methodTests["/methods"]).sort(),
			supportedMethods.sort(),
		);

		const largeConfiguration = { ...configuration, suites: ["large_payloads"] };
		const largeManager = new ApiManager(largeConfiguration);
		const largeInfo = await largeManager.scanApis([]);
		const largeApi = largeInfo.apis.find(
			(api) => api.path === "/payload/large",
		);
		const largeTests = largeManager.prepare({ ...largeInfo, apis: [largeApi] });
		const largePayloadTests = largeTests["/payload/large"].post
			.filter((generatedTest) => generatedTest.name.includes("large data"))
			.slice(0, 1);
		assert.equal(largePayloadTests.length, 1);
		const originalFetch = global.fetch;
		let sentLargePayload;
		global.fetch = async (url, request) => {
			if (String(url).endsWith("/payload/large")) {
				sentLargePayload = JSON.parse(request.body);
			}
			return originalFetch(url, request);
		};
		try {
			assert.equal(
				await runTestsForApi(
					null,
					null,
					null,
					{ ...largeTests, "/payload/large": { post: largePayloadTests } },
					["post"],
					"/payload/large",
					largeConfiguration,
				),
				0,
			);
		} finally {
			global.fetch = originalFetch;
		}
		assert.equal(sentLargePayload.length, 10_000);

		const compositionPaths = [
			"/composition/all-of",
			"/composition/one-of",
			"/composition/any-of",
		];
		const compositionManager = new ApiManager(configuration);
		const compositionInfo = await compositionManager.scanApis([]);
		for (const compositionPath of compositionPaths) {
			const compositionApi = compositionInfo.apis.find(
				(api) => api.path === compositionPath,
			);
			const compositionTests = compositionManager.prepare({
				...compositionInfo,
				apis: [compositionApi],
			});
			const validCompositionTests = compositionTests[compositionPath].post
				.filter((generatedTest) => generatedTest.expectSuccess)
				.slice(0, 1);
			assert.equal(
				validCompositionTests.length,
				1,
				`${compositionPath} generated a valid case`,
			);
			assert.equal(
				await runTestsForApi(
					null,
					null,
					null,
					{
						...compositionTests,
						[compositionPath]: { post: validCompositionTests },
					},
					["post"],
					compositionPath,
					configuration,
				),
				0,
				`${compositionPath} accepted generated data`,
			);
		}

		const decimalApi = compositionInfo.apis.find(
			(api) => api.path === "/number/decimal",
		);
		const decimalTests = compositionManager.prepare({
			...compositionInfo,
			apis: [decimalApi],
		});
		const generatedDecimals = decimalTests["/number/decimal"].post
			.filter(
				(generatedTest) =>
					generatedTest.expectSuccess &&
					Number(generatedTest.name.split(" ")[0]) >= 6,
			)
			.slice(0, 3);
		assert.equal(generatedDecimals.length, 3);
		assert.equal(
			await runTestsForApi(
				null,
				null,
				null,
				{ ...decimalTests, "/number/decimal": { post: generatedDecimals } },
				["post"],
				"/number/decimal",
				configuration,
			),
			0,
		);

		for (const format of [
			"base64",
			"date-time",
			"email",
			"password",
			"url",
			"uuid",
		]) {
			const formatPath = `/formats/${format}`;
			const formatApi = compositionInfo.apis.find(
				(api) => api.path === formatPath,
			);
			const formatTests = compositionManager.prepare({
				...compositionInfo,
				apis: [formatApi],
			});
			const validFormatTests = formatTests[formatPath].post
				.filter((generatedTest) => generatedTest.expectSuccess)
				.slice(0, 1);
			assert.equal(
				validFormatTests.length,
				1,
				`${format} generated a valid value`,
			);
			assert.equal(
				await runTestsForApi(
					null,
					null,
					null,
					{ ...formatTests, [formatPath]: { post: validFormatTests } },
					["post"],
					formatPath,
					configuration,
				),
				0,
				`${format} value passed the mock contract`,
			);
		}

		const enumApi = compositionInfo.apis.find((api) => api.path === "/enum");
		const enumTests = compositionManager.prepare({
			...compositionInfo,
			apis: [enumApi],
		});
		const enumValidTests = enumTests["/enum"].post.filter(
			(generatedTest) => generatedTest.expectSuccess,
		);
		const enumInvalidTests = enumTests["/enum"].post
			.filter((generatedTest) => generatedTest.name.includes("invalid body"))
			.slice(0, 3);
		assert.ok(enumValidTests.length >= 2);
		assert.equal(enumInvalidTests.length, 3);
		const enumFailures = await runTestsForApi(
			null,
			null,
			null,
			{
				...enumTests,
				"/enum": { post: [...enumValidTests, ...enumInvalidTests] },
			},
			["post"],
			"/enum",
			configuration,
		);
		assert.equal(enumFailures, 0);

		const arrayApi = compositionInfo.apis.find((api) => api.path === "/array");
		const arrayTests = compositionManager.prepare({
			...compositionInfo,
			apis: [arrayApi],
		});
		const validArrayTests = arrayTests["/array"].post.filter(
			(generatedTest) => generatedTest.expectSuccess,
		);
		const invalidArrayTests = arrayTests["/array"].post
			.filter((generatedTest) => generatedTest.name.includes("invalid body"))
			.slice(0, 4);
		assert.ok(validArrayTests.length > 0);
		assert.ok(invalidArrayTests.length > 0);
		const arrayFailures = await runTestsForApi(
			null,
			null,
			null,
			{
				...arrayTests,
				"/array": { post: [...validArrayTests, ...invalidArrayTests] },
			},
			["post"],
			"/array",
			configuration,
		);
		assert.equal(arrayFailures, 0);

		const booleanApi = compositionInfo.apis.find(
			(api) => api.path === "/boolean",
		);
		const booleanTests = compositionManager.prepare({
			...compositionInfo,
			apis: [booleanApi],
		});
		const validBooleanTests = booleanTests["/boolean"].post.filter(
			(generatedTest) => generatedTest.expectSuccess,
		);
		const invalidBooleanTests = booleanTests["/boolean"].post
			.filter((generatedTest) => generatedTest.name.includes("invalid body"))
			.slice(0, 3);
		assert.ok(validBooleanTests.length >= 2);
		assert.equal(invalidBooleanTests.length, 3);
		assert.equal(
			await runTestsForApi(
				null,
				null,
				null,
				{
					...booleanTests,
					"/boolean": { post: [...validBooleanTests, ...invalidBooleanTests] },
				},
				["post"],
				"/boolean",
				configuration,
			),
			0,
		);

		const objectApi = compositionInfo.apis.find(
			(api) => api.path === "/object",
		);
		const objectTests = compositionManager.prepare({
			...compositionInfo,
			apis: [objectApi],
		});
		const validObjectTests = objectTests["/object"].post.filter(
			(generatedTest) => generatedTest.expectSuccess,
		);
		const invalidObjectTests = objectTests["/object"].post
			.filter((generatedTest) => generatedTest.name.includes("invalid body"))
			.slice(0, 3);
		assert.ok(validObjectTests.length > 0);
		assert.equal(invalidObjectTests.length, 3);
		assert.equal(
			await runTestsForApi(
				null,
				null,
				null,
				{
					...objectTests,
					"/object": { post: [...validObjectTests, ...invalidObjectTests] },
				},
				["post"],
				"/object",
				configuration,
			),
			0,
		);

		const unknownApi = compositionInfo.apis.find(
			(api) => api.path === "/unknown",
		);
		const unknownTests = compositionManager.prepare({
			...compositionInfo,
			apis: [unknownApi],
		});
		const unknownFallbackTests = unknownTests["/unknown"].post.filter(
			(generatedTest) => generatedTest.expectSuccess,
		);
		assert.ok(unknownFallbackTests.length >= 10);
		assert.equal(
			await runTestsForApi(
				null,
				null,
				null,
				{ ...unknownTests, "/unknown": { post: unknownFallbackTests } },
				["post"],
				"/unknown",
				configuration,
			),
			0,
		);

		const refsApi = compositionInfo.apis.find((api) => api.path === "/refs");
		const refsTests = compositionManager.prepare({
			...compositionInfo,
			apis: [refsApi],
		});
		const validRefsTests = refsTests["/refs"].post.filter(
			(generatedTest) => generatedTest.expectSuccess,
		);
		const invalidRefsTests = refsTests["/refs"].post
			.filter((generatedTest) => generatedTest.name.includes("invalid body"))
			.slice(0, 3);
		assert.ok(validRefsTests.length > 0);
		assert.ok(invalidRefsTests.length > 0);
		assert.equal(
			await runTestsForApi(
				null,
				null,
				null,
				{
					...refsTests,
					"/refs": { post: [...validRefsTests, ...invalidRefsTests] },
				},
				["post"],
				"/refs",
				configuration,
			),
			0,
		);

		const propertyNamesPath = "/object/property-names";
		const propertyNamesConfiguration = {
			...configuration,
			swagger: path.resolve(__dirname, "../mock/property-names-openapi.yaml"),
		};
		const propertyNamesManager = new ApiManager(propertyNamesConfiguration);
		const propertyNamesInfo = await propertyNamesManager.scanApis([]);
		const propertyNamesApi = propertyNamesInfo.apis.find(
			(api) => api.path === propertyNamesPath,
		);
		const propertyNamesTests = propertyNamesManager.prepare({
			...propertyNamesInfo,
			apis: [propertyNamesApi],
		});
		const validPropertyNameTests = propertyNamesTests[
			propertyNamesPath
		].post.filter((generatedTest) => generatedTest.expectSuccess);
		const invalidPropertyNameTests = propertyNamesTests[propertyNamesPath].post
			.filter((generatedTest) => generatedTest.name.includes("invalid body"))
			.slice(0, 3);
		assert.ok(validPropertyNameTests.length > 0);
		assert.equal(invalidPropertyNameTests.length, 3);
		assert.equal(
			await runTestsForApi(
				null,
				null,
				null,
				{
					...propertyNamesTests,
					[propertyNamesPath]: {
						post: [...validPropertyNameTests, ...invalidPropertyNameTests],
					},
				},
				["post"],
				propertyNamesPath,
				propertyNamesConfiguration,
			),
			0,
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
