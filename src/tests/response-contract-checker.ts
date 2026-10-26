import Ajv, { type ValidateFunction } from "ajv";
import type { Api } from "../utils/api";
import type { RestResponse } from "../utils/rest";
import type { References } from "../schema/references";

interface ResponseContent {
	description?: string;
	content?: Record<string, { schema?: unknown }>;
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
	if (
		!api.responseContracts ||
		api.method?.toLowerCase() === "head" ||
		[204, 304].includes(response.status)
	) {
		return null;
	}
	const contract = responseForStatus(api.responseContracts, response.status);
	if (!contract?.content) return null;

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
	let validate = cacheable ? validators.get(schema) : undefined;
	if (!validate) {
		try {
			validate = ajv.compile(schema as object | boolean);
			if (cacheable) validators.set(schema, validate);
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
