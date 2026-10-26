const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const {
	buildSchema,
	NoSchemaIntrospectionCustomRule,
	parse,
	validate,
	execute,
	defaultFieldResolver,
	specifiedRules,
} = require("graphql");

const schema = buildSchema(
	fs.readFileSync(path.join(__dirname, "schema.graphql"), "utf8"),
);
const MAX_BODY_BYTES = 2 * 1024 * 1024;

function queryShapeErrors(document, { maxDepth, maxAliases }) {
	let depthError = false;
	let aliasCount = 0;
	function visit(selectionSet, depth = 0) {
		for (const selection of selectionSet.selections) {
			if (selection.kind === "Field") {
				if (selection.alias) aliasCount += 1;
				if (selection.selectionSet) {
					if (depth + 1 > maxDepth) depthError = true;
					visit(selection.selectionSet, depth + 1);
				}
			} else if (selection.selectionSet) {
				visit(selection.selectionSet, depth);
			}
		}
	}
	for (const definition of document.definitions) {
		if (definition.selectionSet) visit(definition.selectionSet);
	}
	return [
		...(depthError ? ["Query depth limit exceeded"] : []),
		...(aliasCount > maxAliases ? ["Query alias limit exceeded"] : []),
	];
}

function createMockGraphQLServer({
	requireAuth = false,
	enforceFieldAuth = false,
	enforceObjectAuth = false,
	enforceMutationAuth = false,
	delayMs = 0,
	maxDepth = Infinity,
	maxAliases = Infinity,
	maxListAmount = Infinity,
	maxBatchSize = Infinity,
	introspectionEnabled = true,
	exposeSuggestions = true,
	vulnerableInjection = false,
	leakErrors = false,
} = {}) {
	let counter = 0;
	return http.createServer(async (request, response) => {
		response.setHeader("content-type", "application/json; charset=utf-8");
		if (request.method === "OPTIONS") {
			response.setHeader("allow", "POST, OPTIONS");
			response.writeHead(204).end();
			return;
		}
		if (request.method !== "POST") {
			response.setHeader("allow", "POST, OPTIONS");
			response
				.writeHead(405)
				.end(JSON.stringify({ errors: [{ message: "POST required" }] }));
			return;
		}

		const chunks = [];
		let size = 0;
		for await (const chunk of request) {
			size += chunk.length;
			if (size > MAX_BODY_BYTES) {
				response
					.writeHead(413)
					.end(JSON.stringify({ errors: [{ message: "Request too large" }] }));
				return;
			}
			chunks.push(chunk);
		}

		let input;
		try {
			input = JSON.parse(Buffer.concat(chunks).toString("utf8"));
		} catch {
			response
				.writeHead(400)
				.end(JSON.stringify({ errors: [{ message: "Malformed JSON" }] }));
			return;
		}
		if (input?.username === "mock-user" && input.password === "mock-password") {
			response
				.writeHead(200)
				.end(JSON.stringify({ accessToken: "mock-graphql-token" }));
			return;
		}
		if (
			requireAuth &&
			!["Bearer mock-graphql-token", "Bearer mock-admin-token"].includes(
				request.headers.authorization,
			)
		) {
			response
				.writeHead(200)
				.end(JSON.stringify({ errors: [{ message: "Unauthorized" }] }));
			return;
		}

		const batch = Array.isArray(input) ? input : [input];
		if (batch.length > maxBatchSize) {
			response.writeHead(200).end(
				JSON.stringify({
					errors: [{ message: "Batch size limit exceeded" }],
				}),
			);
			return;
		}
		try {
			const results = await Promise.all(
				batch.map(async (entry) => {
					if (typeof entry?.query !== "string") {
						return { errors: [{ message: "query is required" }] };
					}
					if (hasAmountAbove(entry.variables, maxListAmount)) {
						return { errors: [{ message: "List amount limit exceeded" }] };
					}
					if (delayMs > 0) {
						await new Promise((resolve) => setTimeout(resolve, delayMs));
					}
					let document;
					try {
						document = parse(entry.query);
					} catch (error) {
						return { errors: [{ message: error.message }] };
					}
					const rules = introspectionEnabled
						? specifiedRules
						: [...specifiedRules, NoSchemaIntrospectionCustomRule];
					const validationErrors = validate(schema, document, rules);
					const limits = queryShapeErrors(document, { maxDepth, maxAliases });
					if (validationErrors.length || limits.length) {
						const errors = [
							...validationErrors.map((error) => ({ message: error.message })),
							...limits.map((message) => ({ message })),
						];
						return {
							errors: errors.map((error) =>
								!exposeSuggestions
									? {
											message: error.message.replace(/ Did you mean .*\?$/, ""),
										}
									: error,
							),
						};
					}
					const contextValue = {
						role:
							request.headers.authorization === "Bearer mock-admin-token"
								? "ADMIN"
								: "USER",
					};
					const rootValue = {
						health: () => "ok",
						greeting: ({ name }) => `Hello, ${name}!`,
						profile: ({ id }) => makeProfile(id),
						node: ({ id }) => makeProfile(id),
						search: ({ filter }) => {
							if (
								vulnerableInjection &&
								/['";]|--|\bOR\b/i.test(filter.query ?? "")
							) {
								throw new Error(
									"SQL syntax error at /srv/mock/resolvers/search.js",
								);
							}
							const count = Math.max(1, Math.min(filter.limit ?? 1, 100));
							return Array.from({ length: count }, (_, index) =>
								makeProfile(`search-${index + 1}`, filter.query),
							);
						},
						counter: () => counter,
						echo: ({ input: value }) => value,
						incrementCounter: (_args, context) => {
							if (enforceMutationAuth && context.role !== "ADMIN") {
								throw new Error("Forbidden");
							}
							return ++counter;
						},
					};
					const result = await execute({
						schema,
						document,
						variableValues: entry.variables,
						rootValue,
						contextValue,
						fieldResolver: (source, args, context, info) => {
							if (
								enforceObjectAuth &&
								source &&
								typeof source === "object" &&
								"id" in source &&
								source.id !== "1" &&
								context.role !== "ADMIN"
							) {
								throw new Error("Forbidden");
							}
							if (info.fieldName === "privateNotes") {
								if (enforceFieldAuth && context.role !== "ADMIN") {
									throw new Error("Forbidden");
								}
								return `Private notes for ${source.id}`;
							}
							return defaultFieldResolver(source, args, context, info);
						},
					});
					if (leakErrors && result.errors) {
						return {
							...result,
							errors: result.errors.map((error) => ({
								message: error.message,
								extensions: {
									stacktrace: ["Error", " at /srv/mock/resolvers.js:42"],
								},
							})),
						};
					}
					return result;
				}),
			);
			response
				.writeHead(200)
				.end(JSON.stringify(Array.isArray(input) ? results : results[0]));
		} catch (error) {
			response
				.writeHead(500)
				.end(JSON.stringify({ errors: [{ message: String(error) }] }));
		}
	});
}

function hasAmountAbove(value, maximum) {
	if (!value || typeof value !== "object") return false;
	for (const [key, item] of Object.entries(value)) {
		if (["count", "first", "last", "limit", "pageSize", "take"].includes(key)) {
			if (typeof item === "number" && item > maximum) return true;
		}
		if (hasAmountAbove(item, maximum)) return true;
	}
	return false;
}

function makeProfile(id, name = `User ${id}`) {
	return {
		id: String(id),
		name: name ?? `User ${id}`,
		role: "USER",
		contact: { email: `user-${id}@example.test` },
		friend: String(id) === "1" ? makeProfile("2") : null,
	};
}

if (require.main === module) {
	const port = Number(process.env.PORT ?? 4318);
	createMockGraphQLServer().listen(port, "127.0.0.1", () => {
		console.log(`Mock GraphQL server listening on http://127.0.0.1:${port}`);
	});
}

module.exports = { createMockGraphQLServer };
