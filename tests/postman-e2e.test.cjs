const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs/promises");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { PostmanManager } = require("../dist/postman/postman-manager.js");
const { parseConfiguration } = require("../dist/utils/configurator.js");

async function withServer(handler) {
	const server = http.createServer(handler);
	await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
	return {
		server,
		url: `http://127.0.0.1:${server.address().port}`,
		close: () =>
			new Promise((resolve, reject) =>
				server.close((error) => (error ? reject(error) : resolve())),
			),
	};
}

test("Postman v2.1 variables issue API requests while report data redacts secrets", async () => {
	let received;
	const service = await withServer(async (request, response) => {
		const chunks = [];
		for await (const chunk of request) chunks.push(chunk);
		received = {
			url: request.url,
			authorization: request.headers.authorization,
			body: Buffer.concat(chunks).toString("utf8"),
		};
		response.writeHead(200, { "content-type": "text/plain" });
		response.end(`echo=${received.authorization}`);
	});
	const directory = await fs.mkdtemp(
		path.join(os.tmpdir(), "trashpanda-postman-"),
	);
	try {
		const collectionPath = path.join(directory, "collection.json");
		const environmentPath = path.join(directory, "environment.json");
		await fs.writeFile(
			collectionPath,
			JSON.stringify({
				info: {
					name: "API",
					schema:
						"https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
				},
				variable: [{ key: "baseUrl", value: "http://invalid.example" }],
				item: [
					{
						name: "Create item",
						request: {
							method: "POST",
							url: "{{baseUrl}}/items?token={{token}}",
							header: [
								{ key: "authorization", value: "Bearer {{token}}" },
								{ key: "content-type", value: "application/json" },
							],
							body: { mode: "raw", raw: '{"secret":"{{token}}","id":7}' },
						},
					},
				],
			}),
		);
		await fs.writeFile(
			environmentPath,
			JSON.stringify({
				name: "secret environment",
				values: [
					{ key: "baseUrl", value: service.url, enabled: true },
					{
						key: "token",
						value: "postman-secret-value",
						type: "secret",
						enabled: true,
					},
				],
			}),
		);
		const manager = new PostmanManager({
			protocol: "postman",
			postmanCollection: collectionPath,
			postmanEnvironment: environmentPath,
			api: service.url,
			hasAuth: false,
			user: "",
			password: "",
			loginEndpoint: "",
			loginPayload: "",
			skip: [],
			match: [],
			suites: [],
		});
		const apiInfo = await manager.scanApis([]);
		assert.equal(apiInfo.apis.length, 1);
		const api = apiInfo.apis[0];
		const testCase = Object.values(
			manager.prepare(apiInfo)[api.rootPath],
		)[0][0];
		const result = await testCase.executor("");
		assert.equal(received.url, "/items?token=postman-secret-value");
		assert.equal(received.authorization, "Bearer postman-secret-value");
		assert.equal(received.body, '{"secret":"postman-secret-value","id":7}');
		assert.equal(result.status, 200);
		assert.equal(api.path, "/items?token=%5BREDACTED%5D");
		assert.equal(api.requestHeaders.authorization, "[REDACTED]");
		assert.equal(result.url.includes("postman-secret-value"), false);
		assert.equal(result.headers.authorization, "[REDACTED]");
		assert.equal(result.body.value.includes("postman-secret-value"), false);
		assert.equal(result.responseText.includes("postman-secret-value"), false);
		assert.match(result.responseText, /\[REDACTED\]/);
	} finally {
		await service.close();
		await fs.rm(directory, { recursive: true, force: true });
	}
});

test("Postman scripts and dynamic variables fail instead of being emulated", async () => {
	const directory = await fs.mkdtemp(
		path.join(os.tmpdir(), "trashpanda-postman-"),
	);
	try {
		const collectionPath = path.join(directory, "collection.json");
		const base = {
			info: {
				schema:
					"https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
			},
			item: [
				{
					name: "Scripted",
					event: [
						{ listen: "test", script: { exec: ["pm.sendRequest(...)"] } },
						{ name: "Request", request: { url: "http://127.0.0.1/value" } },
					],
				},
			],
		};
		await fs.writeFile(collectionPath, JSON.stringify(base));
		const configuration = {
			protocol: "postman",
			postmanCollection: collectionPath,
			api: "http://127.0.0.1/",
			hasAuth: false,
			user: "",
			password: "",
			loginEndpoint: "",
			loginPayload: "",
			skip: [],
			match: [],
			suites: [],
		};
		await assert.rejects(
			new PostmanManager(configuration).scanApis([]),
			/Postman scripts are unsupported/,
		);
		base.item = [
			{ name: "Dynamic", request: { url: "http://127.0.0.1/{{\u0024guid}}" } },
		];
		await fs.writeFile(collectionPath, JSON.stringify(base));
		await assert.rejects(
			new PostmanManager(configuration).scanApis([]),
			/dynamic variable/,
		);
		assert.throws(
			() =>
				parseConfiguration({ ...configuration, postmanCollection: undefined }),
			/Postman protocol requires a collection/,
		);
	} finally {
		await fs.rm(directory, { recursive: true, force: true });
	}
});
