const assert = require("node:assert/strict");
const test = require("node:test");
const http = require("node:http");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { ApiManager } = require("../dist/api-manager.js");
const {
	addRestRoleScopeTests,
} = require("../dist/tests/rest-role-scope-tests.js");
const { FileReporter } = require("../dist/utils/file-reporter.js");

FileReporter.restReporter = { append() {} };
const { configurationForSaving } = require("../dist/utils/configurator.js");

const openapi = (baseUrl) => ({
	openapi: "3.0.3",
	info: { title: "Role scope fixture", version: "1.0" },
	servers: [{ url: baseUrl }],
	security: [{ oauth: ["global:read"] }],
	paths: {
		"/inherited": {
			get: {
				"x-roles": ["reader"],
				responses: { 200: { description: "ok" } },
			},
		},
		"/override": {
			get: {
				security: [{ oauth: ["operation:read"] }],
				"x-roles": ["admin"],
				responses: { 200: { description: "ok" } },
			},
		},
	},
	components: {
		securitySchemes: {
			oauth: {
				type: "oauth2",
				flows: {
					clientCredentials: {
						tokenUrl: `${baseUrl}/login`,
						scopes: {
							"global:read": "global",
							"operation:read": "operation",
						},
					},
				},
			},
		},
	},
});

test("role-scope checks honor global scopes, operation overrides, and role requirements", async () => {
	const requests = [];
	const server = http.createServer(async (request, response) => {
		if (request.url === "/login") {
			let body = "";
			for await (const chunk of request) body += chunk;
			response.writeHead(200, {
				"content-type": "application/json",
				connection: "close",
			});
			response.end(JSON.stringify({ accessToken: JSON.parse(body).username }));
			return;
		}
		const username = request.headers.authorization?.replace("Bearer ", "");
		requests.push({ path: request.url, username });
		const allow =
			(request.url === "/inherited" && username === "reader") ||
			(request.url === "/override" && username === "admin");
		response.writeHead(allow ? 200 : 403, { connection: "close" });
		response.end();
	});
	await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
	const baseUrl = `http://127.0.0.1:${server.address().port}`;
	const directory = await fs.mkdtemp(
		path.join(os.tmpdir(), "trashpanda-roles-"),
	);
	const schemaPath = path.join(directory, "openapi.json");
	await fs.writeFile(schemaPath, JSON.stringify(openapi(baseUrl)));
	const identities = [
		{
			name: "reader",
			user: "reader",
			password: "pw",
			roles: ["reader"],
			scopes: ["global:read"],
		},
		{
			name: "admin",
			user: "admin",
			password: "pw",
			roles: ["admin"],
			scopes: ["operation:read"],
		},
		{
			name: "unprivileged",
			user: "unprivileged",
			password: "pw",
			roles: [],
			scopes: [],
		},
	];
	const configuration = {
		protocol: "rest",
		swagger: schemaPath,
		api: baseUrl,
		hasAuth: false,
		loginEndpoint: "/login",
		loginPayload: '{"username":"{username}","password":"{password}"}',
		user: "",
		password: "",
		skip: [],
		match: [],
		suites: ["rest_roles_scopes"],
		restRoleScopeIdentities: identities,
	};
	try {
		const apiInfo = await new ApiManager(configuration).scanApis([]);
		const generated = apiInfo.apis.flatMap((operation) => {
			const probes = [];
			addRestRoleScopeTests(0, probes, operation, configuration, [], []);
			return probes;
		});
		assert.equal(generated.length, 2);
		const results = await Promise.all(
			generated.map((probe) => probe.executor("")),
		);
		assert.deepEqual(
			results.map((result) => result.cause),
			[null, null],
		);
		assert.equal(requests.length, 6);
		assert.deepEqual(
			requests
				.filter((request) => request.path === "/inherited")
				.map(({ username }) => username)
				.sort(),
			["admin", "reader", "unprivileged"],
		);
		assert.deepEqual(
			requests
				.filter((request) => request.path === "/override")
				.map(({ username }) => username)
				.sort(),
			["admin", "reader", "unprivileged"],
		);
		const saved = configurationForSaving(configuration);
		assert.deepEqual(
			saved.restRoleScopeIdentities,
			identities.map(({ name, roles, scopes }) => ({ name, roles, scopes })),
		);
	} finally {
		const closed = new Promise((resolve, reject) =>
			server.close((error) => (error ? reject(error) : resolve())),
		);
		server.closeAllConnections();
		await closed;
		await fs.rm(directory, { recursive: true, force: true });
	}
});

test("unsupported x-roles placement and shape fail clearly", async () => {
	const directory = await fs.mkdtemp(
		path.join(os.tmpdir(), "trashpanda-roles-shape-"),
	);
	const schemaPath = path.join(directory, "openapi.json");
	const base = {
		openapi: "3.0.3",
		info: { title: "Invalid roles", version: "1.0" },
		paths: {
			"/items": {
				"x-roles": ["reader"],
				get: { responses: { 200: { description: "ok" } } },
			},
		},
	};
	await fs.writeFile(schemaPath, JSON.stringify(base));
	const manager = new ApiManager({
		swagger: schemaPath,
		api: "http://127.0.0.1",
		skip: [],
		match: [],
		suites: [],
	});
	try {
		await assert.rejects(
			manager.scanApis([]),
			/x-roles is supported only on OpenAPI operations/,
		);
		base.paths["/items"]["x-roles"] = undefined;
		base.paths["/items"].get["x-roles"] = "reader";
		await fs.writeFile(schemaPath, JSON.stringify(base));
		await assert.rejects(
			manager.scanApis([]),
			/Unsupported x-roles shape for GET/,
		);
	} finally {
		await fs.rm(directory, { recursive: true, force: true });
	}
});
