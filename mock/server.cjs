const http = require("node:http");

function createMockRestServer() {
	return http.createServer(
		{ maxHeaderSize: 16 * 1024 * 1024 },
		async (request, response) => {
			const chunks = [];
			for await (const chunk of request) chunks.push(chunk);
			const rawBody = Buffer.concat(chunks).toString();
			const url = new URL(request.url ?? "/", "http://localhost");
			const send = (status, body) => {
				response.writeHead(status, { "content-type": "application/json" });
				response.end(JSON.stringify(body));
			};

			if (url.pathname === "/login" && request.method === "POST") {
				const credentials = JSON.parse(rawBody || "{}");
				if (
					credentials.username === "mock-user" &&
					credentials.password === "mock-password"
				) {
					send(200, { accessToken: "mock-token" });
				} else {
					send(401, { error: "invalid credentials" });
				}
				return;
			}

			if (url.pathname === "/security/public" && request.method === "GET") {
				send(200, { status: "public" });
				return;
			}

			if (url.pathname === "/private" && request.method === "GET") {
				if (request.headers.authorization !== "Bearer mock-token") {
					send(401, { error: "unauthorized" });
				} else {
					send(200, { status: "authorized" });
				}
				return;
			}

			if (url.pathname === "/strings/advanced" && request.method === "POST") {
				const value = JSON.parse(rawBody);
				send(typeof value === "string" ? 201 : 400, {
					accepted: typeof value === "string",
				});
				return;
			}

			if (
				url.pathname === "/methods" &&
				["GET", "PUT", "POST", "DELETE", "OPTIONS", "HEAD", "PATCH"].includes(
					request.method,
				)
			) {
				response.writeHead(200, { "content-type": "application/json" });
				response.end(
					request.method === "HEAD"
						? undefined
						: JSON.stringify({ method: request.method }),
				);
				return;
			}

			if (
				url.pathname === "/object/property-names" &&
				request.method === "POST"
			) {
				const value = JSON.parse(rawBody);
				const valid =
					value !== null &&
					typeof value === "object" &&
					!Array.isArray(value) &&
					Object.keys(value).length > 0 &&
					Object.entries(value).every(
						([key, item]) =>
							["foo", "bar"].includes(key) &&
							Number.isInteger(item) &&
							item >= 1 &&
							item <= 5,
					);
				send(valid ? 201 : 400, {
					accepted: valid,
					keys: Object.keys(value ?? {}),
				});
				return;
			}

			if (url.pathname === "/refs" && request.method === "POST") {
				const value = JSON.parse(rawBody);
				const valid =
					value !== null &&
					typeof value === "object" &&
					Number.isInteger(value.id) &&
					value.id >= 1 &&
					value.id <= 5 &&
					value.detail !== null &&
					typeof value.detail === "object" &&
					typeof value.detail.active === "boolean" &&
					Array.isArray(value.items) &&
					value.items.length >= 1 &&
					value.items.every(
						(item) => Number.isInteger(item) && item >= 1 && item <= 5,
					);
				send(valid ? 201 : 400, { accepted: valid });
				return;
			}

			if (url.pathname === "/unknown" && request.method === "POST") {
				const value = JSON.parse(rawBody);
				send(201, {
					accepted: true,
					kind: Array.isArray(value) ? "array" : typeof value,
				});
				return;
			}

			if (url.pathname === "/object" && request.method === "POST") {
				const value = JSON.parse(rawBody);
				const isRecord = (item) =>
					item !== null && typeof item === "object" && !Array.isArray(item);
				const valid =
					isRecord(value) &&
					Number.isInteger(value.id) &&
					value.id >= 1 &&
					value.id <= 5 &&
					isRecord(value.profile) &&
					typeof value.profile.active === "boolean" &&
					(value.label === undefined || typeof value.label === "string") &&
					Object.entries(value).every(
						([key, item]) =>
							["id", "profile", "label"].includes(key) ||
							typeof item === "string",
					);
				send(valid ? 201 : 400, { accepted: valid });
				return;
			}

			if (url.pathname === "/boolean" && request.method === "POST") {
				const value = JSON.parse(rawBody);
				const valid = typeof value === "boolean";
				send(valid ? 201 : 400, { accepted: valid });
				return;
			}

			if (url.pathname === "/array" && request.method === "POST") {
				const value = JSON.parse(rawBody);
				const valid =
					Array.isArray(value) &&
					value.length >= 1 &&
					value.length <= 3 &&
					value.every(
						(item) => Number.isInteger(item) && item >= 1 && item <= 3,
					);
				send(valid ? 201 : 400, {
					accepted: valid,
					length: Array.isArray(value) ? value.length : null,
				});
				return;
			}

			if (url.pathname === "/enum" && request.method === "POST") {
				const value = JSON.parse(rawBody);
				const valid = value === "red" || value === "blue";
				send(valid ? 201 : 400, { accepted: valid });
				return;
			}

			if (url.pathname.startsWith("/formats/") && request.method === "POST") {
				const value = JSON.parse(rawBody);
				const format = url.pathname.split("/").pop();
				let valid = typeof value === "string";
				try {
					if (format === "base64")
						valid &&= Buffer.from(value, "base64").toString("base64") === value;
					if (format === "date-time")
						valid &&= Number.isFinite(Date.parse(value));
					if (format === "email")
						valid &&= /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value);
					if (format === "password") valid &&= value.length > 0;
					if (format === "url")
						valid &&= ["http:", "https:"].includes(new URL(value).protocol);
					if (format === "uuid")
						valid &&=
							/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
								value,
							);
				} catch {
					valid = false;
				}
				send(valid ? 201 : 400, { format, accepted: valid });
				return;
			}

			if (
				url.pathname.startsWith("/composition/") &&
				request.method === "POST"
			) {
				const value = JSON.parse(rawBody);
				const valid =
					value !== null && typeof value === "object" && !Array.isArray(value);
				send(valid ? 201 : 400, { accepted: valid });
				return;
			}

			if (url.pathname === "/payload/xlarge" && request.method === "POST") {
				const value = JSON.parse(rawBody);
				const bytes = typeof value === "string" ? Buffer.byteLength(value) : 0;
				send(bytes >= 1_000_000 ? 201 : 400, { bytes });
				return;
			}

			if (url.pathname === "/payload/large" && request.method === "POST") {
				const value = JSON.parse(rawBody);
				const bytes = typeof value === "string" ? Buffer.byteLength(value) : 0;
				send(bytes >= 1024 ? 201 : 400, { bytes });
				return;
			}

			if (url.pathname === "/performance/slow" && request.method === "GET") {
				await new Promise((resolve) => setTimeout(resolve, 20));
				send(200, { status: "slow but successful" });
				return;
			}

			if (url.pathname === "/transport/reset" && request.method === "GET") {
				response.destroy();
				return;
			}

			if (url.pathname === "/status/204" && request.method === "GET") {
				response.writeHead(204);
				response.end();
				return;
			}

			if (url.pathname === "/status/400" && request.method === "GET") {
				send(400, { error: "documented client error" });
				return;
			}

			if (url.pathname === "/status/503" && request.method === "GET") {
				send(503, { error: "documented service error" });
				return;
			}

			if (url.pathname === "/health" && request.method === "GET") {
				send(200, { status: "ok" });
				return;
			}

			if (request.method === "GET" && /^\/items\/\d+$/.test(url.pathname)) {
				send(200, {
					item: url.pathname.split("/").pop(),
					tags: url.searchParams.getAll("tag"),
				});
				return;
			}

			const numericBounds = {
				minimum: (value) => value >= 5,
				maximum: (value) => value <= 10,
				bounds: (value) => value >= 5 && value <= 10,
			};
			const numberCase = url.pathname.match(
				/^\/number\/(minimum|maximum|bounds)$/,
			);
			if (request.method === "POST" && url.pathname === "/number/decimal") {
				const value = JSON.parse(rawBody || "null");
				const valid =
					typeof value === "number" &&
					Number.isFinite(value) &&
					value >= -2 &&
					value <= 2;
				send(valid ? 201 : 400, { value });
				return;
			}

			if (
				request.method === "POST" &&
				(numberCase || url.pathname === "/numbers")
			) {
				const value = JSON.parse(rawBody || "null");
				const valid = numberCase
					? numericBounds[numberCase[1]](value)
					: value >= 1 && value <= 10;
				send(Number.isInteger(value) && valid ? 201 : 400, { value });
				return;
			}

			const stringBounds = {
				minimum: (value) => value.length >= 5,
				maximum: (value) => value.length <= 10,
				bounds: (value) => value.length >= 2 && value.length <= 8,
			};
			const stringCase = url.pathname.match(
				/^\/string\/(minimum|maximum|bounds)$/,
			);
			if (request.method === "POST" && stringCase) {
				const value = JSON.parse(rawBody || "null");
				send(
					typeof value === "string" && stringBounds[stringCase[1]](value)
						? 201
						: 400,
					{ value },
				);
				return;
			}

			if (request.method === "GET" && url.pathname.startsWith("/parameters/")) {
				const mode = url.pathname.split("/").pop();
				const value = url.searchParams.get("value");
				const validValue =
					value !== null &&
					Number.isInteger(Number(value)) &&
					Number(value) >= 1 &&
					Number(value) <= 10;
				const valid =
					mode === "optional"
						? value === null || validValue
						: mode === "optional-rejected"
							? validValue
							: mode === "required"
								? validValue
								: mode === "required-accepted"
									? value === null || validValue
									: false;
				send(valid ? 200 : 400, { value });
				return;
			}

			if (url.pathname === "/undocumented-status" && request.method === "GET") {
				send(202, { status: "accepted but undocumented" });
				return;
			}

			if (url.pathname === "/broken" && request.method === "GET") {
				send(500, { error: "deliberate test failure" });
				return;
			}

			send(404, { error: "not found" });
		},
	);
}

if (require.main === module) {
	const port = Number(process.env.PORT ?? 4317);
	createMockRestServer().listen(port, "127.0.0.1", () => {
		console.log(`Mock REST server listening on http://127.0.0.1:${port}`);
	});
}

module.exports = { createMockRestServer };
