import fs from "node:fs/promises";

import type { TrackingValue } from "../generators/possible-values";
import type { Api } from "../utils/api";
import { CliManager } from "../utils/cli-manager";
import type { TrashPandaConfiguration } from "../utils/configurator";
import type { ApiInfo, Test, TestsForApi } from "../utils/types";
import { References } from "../schema/references";

const MAX_COLLECTION_BYTES = 5 * 1024 * 1024;
const MAX_REQUESTS = 200;
const MAX_RESPONSE_BYTES = 1024 * 1024;
const SECRET_NAME =
	/password|secret|token|credential|authorization|api[-_]?key/i;

type JsonObject = Record<string, unknown>;
interface ResolvedRequest {
	name: string;
	method: string;
	url: string;
	headers: Record<string, string>;
	body?: string;
	redactedUrl: string;
	redactedHeaders: Record<string, string>;
	redactedBody?: string;
	secrets: string[];
}

function isObject(value: unknown): value is JsonObject {
	return value !== null && typeof value === "object" && !Array.isArray(value);
}

function redact(value: string, secrets: string[]): string {
	let result = value;
	for (const secret of secrets) {
		if (!secret) continue;
		for (const variant of new Set([secret, encodeURIComponent(secret)])) {
			result = result.replaceAll(variant, "[REDACTED]");
		}
	}
	return result;
}

function variableMap(
	value: unknown,
	label: string,
): Map<string, { value: string; secret: boolean }> {
	if (value === undefined) return new Map();
	const entries = Array.isArray(value)
		? value
		: isObject(value)
			? (value.variable ?? value.values)
			: undefined;
	if (!Array.isArray(entries)) {
		throw new Error(`${label} must contain a Postman variable array`);
	}
	const variables = new Map<string, { value: string; secret: boolean }>();
	for (const entry of entries) {
		if (!isObject(entry) || typeof entry.key !== "string") {
			throw new Error(`${label} contains an invalid variable`);
		}
		if (entry.disabled === true || entry.enabled === false) continue;
		const variableValue = entry.value;
		if (
			typeof variableValue !== "string" &&
			typeof variableValue !== "number" &&
			typeof variableValue !== "boolean"
		) {
			throw new Error(
				`${label} variable ${entry.key} must have a scalar value`,
			);
		}
		variables.set(entry.key, {
			value: String(variableValue),
			secret: entry.type === "secret" || SECRET_NAME.test(entry.key),
		});
	}
	return variables;
}

function substitute(
	value: string,
	variables: Map<string, { value: string; secret: boolean }>,
): string {
	const result = value.replace(/\{\{([^{}]+)\}\}/g, (_match, name: string) => {
		if (name.startsWith("$")) {
			throw new Error(`Postman dynamic variable {{${name}}} is unsupported`);
		}
		const variable = variables.get(name);
		if (!variable) throw new Error(`Unresolved Postman variable {{${name}}}`);
		return variable.value;
	});
	if (/\{\{[^{}]+\}\}/.test(result)) {
		throw new Error(`Unsupported Postman variable expression in ${value}`);
	}
	return result;
}

function requestUrl(value: unknown): string {
	if (typeof value === "string") return value;
	if (isObject(value) && typeof value.raw === "string") return value.raw;
	throw new Error("Postman request URL must be a raw URL string or url.raw");
}

function flattenItems(
	items: unknown[],
	prefix = "",
): Array<{ name: string; request: JsonObject }> {
	const requests: Array<{ name: string; request: JsonObject }> = [];
	for (const item of items) {
		if (!isObject(item) || typeof item.name !== "string") {
			throw new Error("Postman collection contains an invalid item");
		}
		if (item.auth !== undefined) {
			throw new Error(
				`Postman folder/request auth objects are unsupported (${item.name})`,
			);
		}
		if (item.event !== undefined && !Array.isArray(item.event)) {
			throw new Error(`Invalid Postman script declarations (${item.name})`);
		}
		if (Array.isArray(item.event) && item.event.length > 0) {
			throw new Error(`Postman scripts are unsupported (${item.name})`);
		}
		const name = prefix ? `${prefix}/${item.name}` : item.name;
		if (isObject(item.request)) requests.push({ name, request: item.request });
		else if (Array.isArray(item.item))
			requests.push(...flattenItems(item.item, name));
		else throw new Error(`Postman item ${name} has no supported request`);
	}
	return requests;
}

async function readJson(path: string, label: string): Promise<unknown> {
	const content = await fs.readFile(path);
	if (content.byteLength > MAX_COLLECTION_BYTES) {
		throw new Error(`${label} exceeds ${MAX_COLLECTION_BYTES} bytes`);
	}
	try {
		return JSON.parse(content.toString("utf8"));
	} catch (error) {
		throw new Error(
			`Invalid ${label} JSON: ${error instanceof Error ? error.message : String(error)}`,
		);
	}
}

function resolveRequest(
	name: string,
	request: JsonObject,
	variables: Map<string, { value: string; secret: boolean }>,
): ResolvedRequest {
	if (request.auth !== undefined) {
		throw new Error(
			`Postman auth objects are unsupported; use explicit request headers (${name})`,
		);
	}
	const method =
		typeof request.method === "string" ? request.method.toUpperCase() : "GET";
	if (!/^(GET|HEAD|OPTIONS|POST|PUT|PATCH|DELETE)$/.test(method)) {
		throw new Error(`Unsupported Postman HTTP method ${method} (${name})`);
	}
	const url = substitute(requestUrl(request.url), variables);
	const parsedUrl = new URL(url);
	if (
		!["http:", "https:"].includes(parsedUrl.protocol) ||
		parsedUrl.username ||
		parsedUrl.password
	) {
		throw new Error(
			`Postman request URL must be HTTP(S) without embedded credentials (${name})`,
		);
	}
	const headers: Record<string, string> = {};
	if (request.header !== undefined) {
		if (!Array.isArray(request.header))
			throw new Error(`Postman headers must be an array (${name})`);
		for (const header of request.header) {
			if (
				!isObject(header) ||
				typeof header.key !== "string" ||
				header.disabled === true
			)
				continue;
			if (typeof header.value !== "string")
				throw new Error(
					`Postman header ${header.key} has no string value (${name})`,
				);
			headers[header.key] = substitute(header.value, variables);
		}
	}
	let body: string | undefined;
	if (request.body !== undefined) {
		if (!isObject(request.body))
			throw new Error(`Unsupported Postman body (${name})`);
		if (request.body.mode === "raw" && typeof request.body.raw === "string") {
			body = substitute(request.body.raw, variables);
		} else if (
			request.body.mode === "urlencoded" &&
			Array.isArray(request.body.urlencoded)
		) {
			body = request.body.urlencoded
				.filter((entry) => isObject(entry) && entry.disabled !== true)
				.map((entry) => {
					if (
						!isObject(entry) ||
						typeof entry.key !== "string" ||
						typeof entry.value !== "string"
					) {
						throw new Error(`Invalid Postman urlencoded body (${name})`);
					}
					return `${encodeURIComponent(entry.key)}=${encodeURIComponent(substitute(entry.value, variables))}`;
				})
				.join("&");
		} else {
			throw new Error(
				`Unsupported Postman body mode ${String(request.body.mode)} (${name})`,
			);
		}
	}
	const secrets = [...variables.values()]
		.filter((variable) => variable.secret)
		.map((variable) => variable.value);
	const redactedHeaders = Object.fromEntries(
		Object.entries(headers).map(([key, value]) => [
			key,
			SECRET_NAME.test(key) ? "[REDACTED]" : redact(value, secrets),
		]),
	);
	const redactedUrl = new URL(url);
	for (const [key, value] of redactedUrl.searchParams) {
		redactedUrl.searchParams.set(
			key,
			SECRET_NAME.test(key) ? "[REDACTED]" : redact(value, secrets),
		);
	}
	return {
		name: redact(name, secrets),
		method,
		url,
		headers,
		body,
		redactedUrl: redact(redactedUrl.href, secrets),
		redactedHeaders,
		redactedBody: body === undefined ? undefined : redact(body, secrets),
		secrets,
	};
}

function makeApi(request: ResolvedRequest): Api {
	const url = new URL(request.redactedUrl);
	return {
		path: `${url.pathname}${url.search}`,
		rootPath: request.name,
		duration: 3000,
		method: request.method as Api["method"],
		securityHeaders: [],
		possibleStatuses: [],
		body: {},
		resolvedPathParameters: {},
		resolvedQueryParameters: {},
		requestContentType: request.redactedHeaders["content-type"],
		requestHeaders: request.redactedHeaders,
		rawBody: true,
	};
}

async function execute(request: ResolvedRequest) {
	const started = Date.now();
	try {
		const response = await fetch(request.url, {
			method: request.method,
			headers: request.headers,
			body: ["GET", "HEAD"].includes(request.method) ? undefined : request.body,
			signal: AbortSignal.timeout(10_000),
			redirect: "error",
		});
		const reader = response.body?.getReader();
		const decoder = new TextDecoder();
		let responseText = "";
		let bytes = 0;
		while (reader && bytes < MAX_RESPONSE_BYTES) {
			const { done, value } = await reader.read();
			if (done) break;
			const chunk = value.subarray(0, MAX_RESPONSE_BYTES - bytes);
			bytes += chunk.byteLength;
			responseText += decoder.decode(chunk, {
				stream: bytes < MAX_RESPONSE_BYTES,
			});
			if (chunk.byteLength < value.byteLength || bytes >= MAX_RESPONSE_BYTES) {
				await reader.cancel();
				break;
			}
		}
		responseText = redact(responseText + decoder.decode(), request.secrets);
		const headers = Object.fromEntries(response.headers.entries());
		for (const [key, value] of Object.entries(headers))
			headers[key] = redact(value, request.secrets);
		const statusText = redact(response.statusText, request.secrets);
		const cause =
			response.status >= 500 ? `HTTP ${response.status} ${statusText}` : null;
		const body: TrackingValue<unknown> = {
			pathOfInterest: "Postman request body",
			reasonOfInterest: `Imported collection request ${request.name}`,
			series: "Postman",
			value: request.redactedBody ?? "",
		};
		return {
			cause,
			headers: request.redactedHeaders,
			body,
			url: request.redactedUrl,
			status: response.status,
			statusText,
			responseText,
			responseHeaders: headers,
			duration: Date.now() - started,
		};
	} catch (error) {
		return {
			cause: redact(
				`Postman request failed: ${error instanceof Error ? error.message : String(error)}`,
				request.secrets,
			),
			headers: request.redactedHeaders,
			body: {
				pathOfInterest: "Postman request body",
				reasonOfInterest: `Imported collection request ${request.name}`,
				series: "Postman",
				value: request.redactedBody ?? "",
			},
			url: request.redactedUrl,
			status: -1,
			statusText: "",
			responseText: "",
			responseHeaders: {},
			duration: Date.now() - started,
		};
	}
}

export class PostmanManager {
	private readonly requests = new Map<string, ResolvedRequest>();

	constructor(private readonly configuration: TrashPandaConfiguration) {}

	async scanApis(args: string[]): Promise<ApiInfo> {
		if (!this.configuration.postmanCollection) {
			throw new Error("Postman protocol requires a collection v2.1 JSON path");
		}
		const collection = await readJson(
			this.configuration.postmanCollection,
			"Postman collection",
		);
		if (
			!isObject(collection) ||
			!isObject(collection.info) ||
			!Array.isArray(collection.item)
		) {
			throw new Error(
				"Invalid Postman collection: expected a v2.1 collection object",
			);
		}
		if (collection.auth !== undefined) {
			throw new Error(
				"Postman collection auth objects are unsupported; use explicit headers",
			);
		}
		const version = collection.info.schema;
		if (typeof version !== "string" || !/collection\/v2\.1\./.test(version)) {
			throw new Error("Only Postman Collection v2.1 is supported");
		}
		if (collection.event !== undefined && !Array.isArray(collection.event)) {
			throw new Error("Invalid Postman collection script declarations");
		}
		if (Array.isArray(collection.event) && collection.event.length > 0) {
			throw new Error("Postman collection scripts are unsupported");
		}
		const variables = variableMap(collection.variable, "Postman collection");
		if (this.configuration.postmanEnvironment) {
			const environment = await readJson(
				this.configuration.postmanEnvironment,
				"Postman environment",
			);
			for (const [key, value] of variableMap(
				environment,
				"Postman environment",
			))
				variables.set(key, value);
			const environmentEntries = Array.isArray(environment)
				? environment
				: isObject(environment)
					? (environment.variable ?? environment.values)
					: [];
			if (!Array.isArray(environmentEntries)) {
				throw new Error("Postman environment must contain a variable array");
			}
			for (const entry of environmentEntries) {
				if (
					isObject(entry) &&
					typeof entry.key === "string" &&
					(entry.disabled === true || entry.enabled === false)
				) {
					variables.delete(entry.key);
				}
			}
		}
		const flattened = flattenItems(collection.item);
		if (flattened.length > MAX_REQUESTS)
			throw new Error(
				`Postman collections are limited to ${MAX_REQUESTS} requests`,
			);
		const baseOrigin = new URL(this.configuration.api).origin;
		const resolved = flattened
			.filter(
				({ name }) =>
					args.length === 0 || args.some((arg) => name.includes(arg)),
			)
			.map(({ name, request }) => resolveRequest(name, request, variables));
		const requestNames = new Set<string>();
		for (const request of resolved) {
			if (requestNames.has(request.name)) {
				throw new Error(`Duplicate Postman request name ${request.name}`);
			}
			requestNames.add(request.name);
		}
		for (const request of resolved) {
			if (new URL(request.url).origin !== baseOrigin) {
				throw new Error(
					`Postman request ${request.name} must share the configured API origin`,
				);
			}
			this.requests.set(request.name, request);
		}
		CliManager.log(`Found ${resolved.length} Postman collection requests...`);
		return {
			apis: resolved.map(makeApi),
			refs: new References(new Map<string, unknown>()),
			paths: {} as ApiInfo["paths"],
		};
	}

	prepare(apiInfo: ApiInfo): TestsForApi {
		const tests: TestsForApi = {};
		for (const api of apiInfo.apis) {
			const request = this.requests.get(api.rootPath);
			if (!request) throw new Error(`Missing Postman request ${api.rootPath}`);
			const test: Test = {
				api,
				name: `Postman ${request.name}`,
				expectSuccess: true,
				errors: [],
				executor: async () => execute(request),
			};
			let group = tests[api.rootPath];
			if (!group) {
				group = {};
				tests[api.rootPath] = group;
			}
			let methodTests = group[api.method];
			if (!methodTests) {
				methodTests = [];
				group[api.method] = methodTests;
			}
			methodTests.push(test);
		}
		return tests;
	}
}
