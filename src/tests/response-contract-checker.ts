import Ajv, { type ValidateFunction } from "ajv";
import type { Api } from "../utils/api";
import type { RestResponse } from "../utils/rest";
import type { References } from "../schema/references";

interface ResponseContent {
	description?: string;
	content?: Record<string, { schema?: unknown }>;
	headers?: Record<string, { required?: boolean; schema?: unknown }>;
}

const ajv = new Ajv({ allErrors: true, strict: false, validateFormats: false });
const validators = new WeakMap<object, ValidateFunction>();

function prepareSchema(schema: unknown, refs: References): unknown {
	const definitions: Record<string, unknown> = {};
	const rewrite = (value: unknown): unknown => {
		if (Array.isArray(value)) return value.map(rewrite);
		if (!value || typeof value !== "object") return value;
		const object = value as Record<string, unknown>;
		if (typeof object.$ref === "string") {
			const name = Buffer.from(object.$ref).toString("base64url");
			if (!(name in definitions)) {
				definitions[name] = {};
				definitions[name] = rewrite(refs.get(object.$ref));
			}
			return { $ref: `#/definitions/${name}` };
		}
		return Object.fromEntries(
			Object.entries(object).map(([key, nested]) => [key, rewrite(nested)]),
		);
	};
	const root = rewrite(schema);
	if (typeof root === "boolean") return root;
	return {
		...(root && typeof root === "object" && !Array.isArray(root) ? root : {}),
		definitions,
	};
}

export function prepareResponseContracts(
	responses: Record<string, unknown>,
	refs: References,
): Record<string, ResponseContent> {
	return Object.fromEntries(
		Object.entries(responses).map(([status, value]) => {
			let response = value as Record<string, unknown>;
			if (typeof response.$ref === "string") {
				response = refs.get(response.$ref) as unknown as Record<
					string,
					unknown
				>;
			}
			const content = response.content as
				| Record<string, { schema?: unknown }>
				| undefined;
			const headers = response.headers as
				| Record<string, Record<string, unknown>>
				| undefined;
			return [
				status,
				{
					description: response.description as string | undefined,
					content: content
						? Object.fromEntries(
								Object.entries(content).map(([mediaType, media]) => [
									mediaType,
									{ schema: prepareSchema(media.schema, refs) },
								]),
							)
						: undefined,
					headers: headers
						? Object.fromEntries(
								Object.entries(headers).map(([name, header]) => {
									const resolved =
										typeof header.$ref === "string"
											? (refs.get(header.$ref) as unknown as Record<
													string,
													unknown
												>)
											: header;
									return [
										name,
										{
											required: resolved.required === true,
											schema:
												resolved.schema === undefined
													? undefined
													: prepareSchema(resolved.schema, refs),
										},
									];
								}),
							)
						: undefined,
				},
			];
		}),
	);
}

function matchesMediaType(expected: string, actual: string): boolean {
	if (expected === actual || expected === "*/*") return true;
	const [expectedType, expectedSubtype] = expected.split("/");
	const [actualType, actualSubtype] = actual.split("/");
	return (
		expectedType === actualType &&
		(expectedSubtype === "*" ||
			expectedSubtype === actualSubtype ||
			(expectedSubtype.startsWith("*+") &&
				actualSubtype.endsWith(expectedSubtype.slice(1))))
	);
}

function responseForStatus(
	contracts: Record<string, ResponseContent>,
	status: number,
): ResponseContent | undefined {
	return (
		contracts[String(status)] ??
		contracts[`${Math.floor(status / 100)}XX`] ??
		contracts.default
	);
}

export function checkResponseContract(
	api: Api,
	response: RestResponse,
): string | null {
	if (!api.responseContracts) return null;
	const contract = responseForStatus(api.responseContracts, response.status);
	if (!contract) return null;
	for (const [name, header] of Object.entries(contract.headers ?? {})) {
		const value = response.responseHeaders[name.toLowerCase()];
		if (header.required && value === undefined) {
			return `Required response header ${name} is missing for status ${response.status}`;
		}
		if (header.schema !== undefined && value !== undefined) {
			const cacheable =
				header.schema !== null && typeof header.schema === "object";
			let validate = cacheable
				? validators.get(header.schema as object)
				: undefined;
			if (!validate) {
				try {
					validate = ajv.compile(header.schema as object | boolean);
					if (cacheable) validators.set(header.schema as object, validate);
				} catch (error) {
					return `Could not compile response header schema for ${name}: ${String(error)}`;
				}
			}
			if (!validate(value)) {
				return `Response header ${name} does not match schema for status ${response.status}`;
			}
		}
	}
	if (
		api.method?.toLowerCase() === "head" ||
		[204, 304].includes(response.status) ||
		!contract.content
	) {
		return null;
	}

	const actualMediaType = response.responseHeaders["content-type"]
		?.split(";", 1)[0]
		.trim()
		.toLowerCase();
	const entry = Object.entries(contract.content).find(([mediaType]) =>
		actualMediaType
			? matchesMediaType(mediaType.toLowerCase(), actualMediaType)
			: false,
	);
	if (!entry) {
		return `Response content type ${actualMediaType ?? "(missing)"} does not match declared content for status ${response.status}`;
	}
	const [, media] = entry;
	if (media.schema === undefined) return null;

	let value: unknown = response.responseText;
	if (/^application\/(?:[\w.+-]*\+)?json$/i.test(actualMediaType ?? "")) {
		try {
			value = JSON.parse(response.responseText);
		} catch {
			return `Malformed JSON response for status ${response.status}`;
		}
	}

	const schema = media.schema;
	const cacheable = schema !== null && typeof schema === "object";
	let validate = cacheable ? validators.get(schema as object) : undefined;
	if (!validate) {
		try {
			validate = ajv.compile(schema as object | boolean);
			if (cacheable) validators.set(schema as object, validate);
		} catch (error) {
			return `Could not compile response schema for status ${response.status}: ${String(error)}`;
		}
	}
	if (!validate(value)) {
		const details = validate.errors
			?.map((error) => `${error.instancePath || "/"} ${error.message}`)
			.join("; ");
		return `Response body does not match schema for status ${response.status}: ${details ?? "invalid value"}`;
	}
	return null;
}

export function checkMethodBehavior(
	api: Api,
	response: RestResponse,
): string | null {
	const location = response.responseHeaders.location;
	if ([301, 302, 303, 307, 308].includes(response.status)) {
		if (!location)
			return `Redirect response ${response.status} is missing Location`;
		try {
			new URL(location, "http://trashpanda.invalid");
		} catch {
			return `Redirect response ${response.status} has an invalid Location`;
		}
	}
	if (api.method.toLowerCase() === "head" && response.responseText.length > 0) {
		return "HEAD response must not include a body";
	}

	const allow = response.responseHeaders.allow;
	if (response.status === 405 && !allow) {
		return "405 response is missing the required Allow header";
	}
	if (allow && api.allowedMethods?.length) {
		const allowed = new Set(
			allow.split(",").map((method) => method.trim().toUpperCase()),
		);
		const missing = api.allowedMethods.filter((method) => !allowed.has(method));
		if (missing.length > 0) {
			return `Allow header omits documented methods: ${missing.join(", ")}`;
		}
	}
	return null;
}
