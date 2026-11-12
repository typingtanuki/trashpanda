const assert = require("node:assert/strict");
const test = require("node:test");
const http = require("node:http");
const {
	addRestRateLimitTests,
	describeRetryAfter,
} = require("../dist/tests/rest-rate-limit-tests.js");
const { FileReporter } = require("../dist/utils/file-reporter.js");
const { parseConfiguration } = require("../dist/utils/configurator.js");

FileReporter.restReporter = { append() {} };

const api = (method = "get") => ({
	path: "/items",
	rootPath: "/items",
	duration: 300,
	method,
	securityHeaders: [],
	possibleStatuses: ["200"],
	body: {},
	resolvedPathParameters: {},
	resolvedQueryParameters: {},
});

async function withServer(handler, run) {
	const server = http.createServer(handler);
	await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
	const url = `http://127.0.0.1:${server.address().port}`;
	try {
		await run(url);
	} finally {
		const closed = new Promise((resolve, reject) =>
			server.close((error) => (error ? reject(error) : resolve())),
		);
		server.closeAllConnections();
		await closed;
	}
}

function config(apiUrl, overrides = {}) {
	return {
		protocol: "rest",
		api: apiUrl,
		hasAuth: false,
		loginEndpoint: "",
		loginPayload: "",
		user: "",
		password: "",
		skip: [],
		match: [],
		suites: ["rest_rate_limits"],
		...overrides,
	};
}

function generated(apiInfo, apiUrl, overrides = {}) {
	const tests = [];
	addRestRateLimitTests(
		0,
		tests,
		apiInfo,
		config(apiUrl, overrides),
		[],
		[],
		[],
	);
	return tests;
}

function rateResponse(response, status, headers = {}) {
	response.writeHead(status, { connection: "close", ...headers });
	response.end();
}

test("rate-limit probe stops at 429 and records retry and rate-limit headers", async () => {
	let count = 0;
	await withServer(
		(_request, response) => {
			count++;
			if (count === 3) {
				rateResponse(response, 429, {
					"retry-after": "3",
					"ratelimit-limit": "2",
					"ratelimit-remaining": "0",
					"ratelimit-reset": "7",
				});
			} else {
				rateResponse(response, 200);
			}
		},
		async (url) => {
			const checks = generated(api(), url, {
				restRateLimitRequests: 5,
				restRateLimitExpect429: true,
			});
			assert.equal(checks.length, 1);
			const result = await checks[0].executor("");
			assert.equal(count, 3);
			assert.equal(result.status, 429);
			assert.equal(result.cause, null);
			assert.match(result.observation, /retry-after=3 seconds/);
			assert.match(result.observation, /ratelimit-limit=2/);
			assert.match(result.observation, /ratelimit-remaining=0/);
			assert.match(result.observation, /ratelimit-reset=7/);
		},
	);
});

test("missing 429 is informational unless explicitly required", async () => {
	let count = 0;
	await withServer(
		(_request, response) => {
			count++;
			rateResponse(response, 200);
		},
		async (url) => {
			const optional = generated(api(), url, { restRateLimitRequests: 2 });
			const observed = await optional[0].executor("");
			assert.equal(count, 2);
			assert.equal(observed.cause, null);

			count = 0;
			const required = generated(api(), url, {
				restRateLimitRequests: 2,
				restRateLimitExpect429: true,
			});
			const failure = await required[0].executor("");
			assert.equal(count, 2);
			assert.match(failure.cause, /Expected HTTP 429 within 2 requests/);
		},
	);
});

test("Retry-After HTTP-date values are interpreted and invalid values are preserved", () => {
	const futureDate = new Date(Date.now() + 10_000).toUTCString();
	assert.match(describeRetryAfter(futureDate), /\(about \d+ seconds\)/);
	assert.equal(describeRetryAfter("soon"), "soon (unrecognized format)");
});

test("mutation methods require opt-in and request budgets are bounded", () => {
	assert.equal(generated(api("post"), "http://127.0.0.1").length, 0);
	assert.equal(
		generated(api("post"), "http://127.0.0.1", {
			restRateLimitMutationsEnabled: true,
		}).length,
		1,
	);
	const base = {
		protocol: "rest",
		swagger: "./openapi.json",
		api: "http://127.0.0.1",
		hasAuth: false,
		loginEndpoint: "",
		loginPayload: "",
		user: "",
		password: "",
		skip: [],
		match: [],
		suites: ["rest_rate_limits"],
	};
	assert.throws(
		() => parseConfiguration({ ...base, restRateLimitRequests: 1 }),
		/Too small/,
	);
	assert.throws(
		() => parseConfiguration({ ...base, restRateLimitRequests: 21 }),
		/Too big/,
	);
	assert.equal(
		parseConfiguration({ ...base, restRateLimitRequests: 20 })
			.restRateLimitRequests,
		20,
	);
});
