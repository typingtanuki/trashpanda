import type { TrackingValue } from "../generators/possible-values";
import type { Api } from "../utils/api";
import { CliManager } from "../utils/cli-manager";
import { References } from "../schema/references";
import type { TrashPandaConfiguration } from "../utils/configurator";
import type { ApiInfo, Test, TestsForApi } from "../utils/types";
import { loadWsdl, type WsdlOperation } from "../wsdl/wsdl-parser";

const MAX_SELECTED_OPERATIONS = 20;
const MAX_RESPONSE_BYTES = 1024 * 1024;

function operationSelector(operation: WsdlOperation): string {
	return `${operation.serviceName}.${operation.portName}.${operation.operationName}`;
}

function makeApi(operation: WsdlOperation): Api {
	const selector = operationSelector(operation);
	return {
		path: `/soap/${encodeURIComponent(selector)}`,
		rootPath: selector,
		duration: 3000,
		method: "POST" as Api["method"],
		securityHeaders: [],
		possibleStatuses: [],
		body: {},
		resolvedPathParameters: {},
		resolvedQueryParameters: {},
		requestContentType:
			operation.soapVersion === "1.1"
				? "text/xml; charset=utf-8"
				: "application/soap+xml; charset=utf-8",
	};
}

export class SoapManager {
	private operations = new Map<string, WsdlOperation>();

	constructor(private readonly configuration: TrashPandaConfiguration) {}

	async scanApis(args: string[]): Promise<ApiInfo> {
		if (!this.configuration.wsdl) {
			throw new Error(
				"SOAP protocol requires a WSDL 1.1 definition path or URL",
			);
		}
		const selected = this.configuration.soapOperations ?? [];
		if (!selected.length || selected.length > MAX_SELECTED_OPERATIONS) {
			throw new Error(
				`Select between 1 and ${MAX_SELECTED_OPERATIONS} SOAP operations explicitly`,
			);
		}
		const definition = await loadWsdl(this.configuration.wsdl);
		const matching = new Map(
			definition.operations.map((operation) => [
				operationSelector(operation),
				operation,
			]),
		);
		const missing = selected.filter((selector) => !matching.has(selector));
		if (missing.length) {
			throw new Error(
				`SOAP operation not found in WSDL: ${missing.join(", ")}`,
			);
		}
		const baseOrigin = new URL(this.configuration.api).origin;
		const operations = selected
			.flatMap((selector) => {
				const operation = matching.get(selector);
				return operation ? [operation] : [];
			})
			.filter(
				(operation) =>
					args.length === 0 ||
					args.some((arg) => operationSelector(operation).includes(arg)),
			);
		for (const operation of operations) {
			const endpoint = new URL(operation.endpoint, this.configuration.api);
			if (endpoint.origin !== baseOrigin) {
				throw new Error(
					`SOAP endpoint for ${operationSelector(operation)} must share the configured API origin`,
				);
			}
			operation.endpoint = endpoint.href;
			this.operations.set(operationSelector(operation), operation);
		}
		const apis = operations.map(makeApi);
		CliManager.log(`Found ${apis.length} selected SOAP operations...`);
		return {
			apis,
			refs: new References(new Map<string, unknown>()),
			paths: {} as ApiInfo["paths"],
		};
	}

	prepare(apiInfo: ApiInfo): TestsForApi {
		const tests: TestsForApi = {};
		for (const api of apiInfo.apis) {
			const operation = this.operations.get(api.rootPath);
			if (!operation)
				throw new Error(`Missing SOAP operation for ${api.rootPath}`);
			const selector = operationSelector(operation);
			const validBody = soapEnvelope(operation, false);
			const invalidBody = soapEnvelope(operation, true);
			const cases = [
				this.makeTest(
					api,
					operation,
					"Valid SOAP invocation",
					validBody,
					false,
				),
				this.makeTest(
					api,
					operation,
					"Malformed SOAP envelope",
					invalidBody,
					true,
				),
			];
			let group = tests[selector];
			if (!group) {
				group = {};
				tests[selector] = group;
			}
			group[api.method] = cases;
		}
		return tests;
	}

	private makeTest(
		api: Api,
		operation: WsdlOperation,
		name: string,
		xml: string,
		expectFailure: boolean,
	): Test {
		const body: TrackingValue<unknown> = {
			pathOfInterest: "SOAP Envelope",
			reasonOfInterest: name,
			series: "WSDL",
			value: xml,
		};
		return {
			api,
			name,
			expectSuccess: !expectFailure,
			errors: [],
			executor: (token) =>
				executeSoap(api, operation, token, body, expectFailure),
		};
	}
}

function xmlEscape(value: string): string {
	return value
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll('"', "&quot;")
		.replaceAll("'", "&apos;");
}

function xmlName(value: string): string {
	const components = value.split("#");
	const name = components[components.length - 1] ?? "";
	if (!/^[A-Za-z_][A-Za-z0-9_.-]*$/.test(name)) {
		throw new Error(`Unsupported XML name in WSDL: ${value}`);
	}
	return name;
}

function samplePartValue(part: WsdlOperation["inputParts"][number]): string {
	const parts = part.type?.split("#") ?? [];
	const type = parts[parts.length - 1];
	if (type === "boolean") return "true";
	if (type && ["byte", "short", "int", "integer", "long"].includes(type))
		return "1";
	if (type && ["decimal", "double", "float"].includes(type)) return "1.0";
	if (type === "date") return "2000-01-01";
	if (type === "dateTime") return "2000-01-01T00:00:00Z";
	return "string";
}

function soapEnvelope(operation: WsdlOperation, malformed: boolean): string {
	if (malformed) return "<soap:Envelope><soap:Body><";
	const soapNamespace =
		operation.soapVersion === "1.1"
			? "http://schemas.xmlsoap.org/soap/envelope/"
			: "http://www.w3.org/2003/05/soap-envelope";
	const operationNamespace = operation.portTypeName.split("#")[0] ?? "";
	const operationName = xmlName(operation.operationName);
	const parts = operation.inputParts
		.map((part, index) => {
			const element = part.element;
			const elementNamespace = element?.split("#")[0];
			const name = xmlName(element ?? part.name);
			if (element && elementNamespace) {
				const prefix = `part${index}`;
				return `<${prefix}:${name} xmlns:${prefix}="${xmlEscape(elementNamespace)}">${xmlEscape(samplePartValue(part))}</${prefix}:${name}>`;
			}
			const value = xmlEscape(samplePartValue(part));
			return `<${name}>${value}</${name}>`;
		})
		.join("");
	const requestBody =
		operation.style === "document" &&
		operation.inputParts.length > 0 &&
		operation.inputParts.every((part) => part.element)
			? parts
			: `<tns:${operationName}>${parts}</tns:${operationName}>`;
	return `<soap:Envelope xmlns:soap="${soapNamespace}" xmlns:tns="${xmlEscape(operationNamespace)}"><soap:Body>${requestBody}</soap:Body></soap:Envelope>`;
}

async function readResponseBody(response: Response): Promise<string> {
	const reader = response.body?.getReader();
	if (!reader) return "";
	const decoder = new TextDecoder();
	let text = "";
	let bytes = 0;
	while (bytes < MAX_RESPONSE_BYTES) {
		const { done, value } = await reader.read();
		if (done) break;
		const remaining = MAX_RESPONSE_BYTES - bytes;
		const chunk = value.subarray(0, remaining);
		bytes += chunk.byteLength;
		text += decoder.decode(chunk, { stream: bytes < MAX_RESPONSE_BYTES });
		if (chunk.byteLength < value.byteLength || bytes >= MAX_RESPONSE_BYTES) {
			await reader.cancel();
			break;
		}
	}
	return text + decoder.decode();
}

async function executeSoap(
	api: Api,
	operation: WsdlOperation,
	token: string,
	body: TrackingValue<unknown>,
	expectFailure: boolean,
) {
	const headers: Record<string, string> = {
		"content-type": api.requestContentType ?? "text/xml; charset=utf-8",
		accept: "text/xml, application/soap+xml",
	};
	if (token) headers.authorization = token;
	if (operation.soapVersion === "1.1" && operation.soapAction !== undefined) {
		headers.soapaction = `"${operation.soapAction.replaceAll('"', "")}"`;
	}
	if (operation.soapVersion === "1.2" && operation.soapAction !== undefined) {
		headers["content-type"] +=
			`; action="${operation.soapAction.replaceAll('"', "")}"`;
	}
	const started = Date.now();
	try {
		const response = await fetch(operation.endpoint, {
			method: "POST",
			headers,
			body: String(body.value),
			signal: AbortSignal.timeout(10_000),
			redirect: "error",
		});
		const responseText = await readResponseBody(response);
		const responseHeaders = Object.fromEntries(response.headers.entries());
		const fault = /<(?:[\w.-]+:)?Fault(?:\s|>)/i.test(responseText);
		const rejected = response.status >= 400 || fault;
		const cause = expectFailure
			? rejected
				? null
				: "Malformed SOAP request was not rejected"
			: response.status < 200 || response.status >= 300 || fault
				? `SOAP ${operation.soapVersion} request failed: HTTP ${response.status}${fault ? " SOAP Fault" : ""}`
				: null;
		return {
			cause,
			headers,
			body,
			url: operation.endpoint,
			status: response.status,
			statusText: response.statusText,
			responseText,
			responseHeaders,
			duration: Date.now() - started,
		};
	} catch (error) {
		return {
			cause: `SOAP transport failure: ${error instanceof Error ? error.message : String(error)}`,
			headers,
			body,
			url: operation.endpoint,
			status: -1,
			statusText: "",
			responseText: "",
			responseHeaders: {},
			duration: Date.now() - started,
		};
	}
}
