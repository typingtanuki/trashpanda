import SwaggerParser from "@apidevtools/swagger-parser";
import { type OpenAPI, OpenAPIV3 } from "openapi-types";

import { ParameterLocation } from "./generators/generator-configuration";
import {
	generateInvalidBodies,
	makeInvalid,
} from "./generators/invalid-generator";
import { Series } from "./generators/series";
import {
	generateValidBodies,
	limitVariations,
	makeValid,
} from "./generators/valid-generator";
import type { ParameterDescription } from "./schema/parameter-description";
import type { ReferenceDescription } from "./schema/reference-description";
import { References } from "./schema/references";
import {
	TypeType,
	type MediaTypeDescription,
	type TypeDescription,
} from "./schema/type-description";
import { addAuthTests } from "./tests/auth-tests";
import { addRestRateLimitTests } from "./tests/rest-rate-limit-tests";
import { addRestRoleScopeTests } from "./tests/rest-role-scope-tests";
import { addRestAuthorizationTests } from "./tests/rest-authorization-tests";
import { addMalformedRequestTests } from "./tests/malformed-request-tests";
import { prepareResponseContracts } from "./tests/response-contract-checker";
import { addInvalidBodiesTests } from "./tests/invalid-body-tests";
import { addInvalidDataTests } from "./tests/invalid-data-tests";
import { addValidDataTests } from "./tests/valid-data-tests";
import type { Api } from "./utils/api";
import { BarType, CliManager } from "./utils/cli-manager";
import { TestSuites, type TrashPandaConfiguration } from "./utils/configurator";
import { removeValue } from "./utils/list";
import { safeStringify } from "./utils/safe-stringify";
import { resolveSchema } from "./utils/swagger-utils";
import type {
	ApiInfo,
	SecuredPath,
	Test,
	TestGeneratorParameters,
	TestsForApi,
	TestsForMethod,
} from "./utils/types";

import PathsObject = OpenAPIV3.PathsObject;
import HttpMethods = OpenAPIV3.HttpMethods;
import PathItemObject = OpenAPIV3.PathItemObject;
import ParameterObject = OpenAPIV3.ParameterObject;
import OperationObject = OpenAPIV3.OperationObject;

interface ExtendedAPI extends OpenAPIV3.OperationObject {
	"x-duration"?: number;
	"x-roles"?: unknown;
}

export class ApiManager {
	constructor(private readonly configuration: TrashPandaConfiguration) {}

	async scanApis(args: string[]): Promise<ApiInfo> {
		if (!this.configuration.swagger) {
			throw new Error("REST protocol requires an OpenAPI/Swagger schema path");
		}
		const document: OpenAPI.Document = await SwaggerParser.parse(
			this.configuration.swagger,
		);
		const refs: References = new References(
			await SwaggerParser.resolve(document),
		);
		const paths: PathsObject<string, any> = document.paths as any;

		const documentV3 = document as OpenAPIV3.Document;
		const apis = this.extractApis(
			paths,
			refs,
			args,
			documentV3.security ?? [],
			documentV3.components?.securitySchemes ?? {},
		);
		apis.sort((a: Api, b: Api) => -a.path.localeCompare(b.path));

		CliManager.log(`Found ${apis.length} APIs...`);
		return { apis, refs, paths };
	}

	prepare(apiInfo: ApiInfo): TestsForApi {
		const apis = apiInfo.apis;
		const refs = apiInfo.refs;
		const paths = apiInfo.paths;

		const out: TestsForApi = {};
		if (this.configuration.suites.includes(TestSuites.rest_authorization)) {
			for (const probe of this.configuration.restAuthorizationProbes ?? []) {
				if (
					!apis.some(
						(api) =>
							api.path === probe.path &&
							api.method.toUpperCase() === probe.method,
					)
				) {
					throw new Error(
						`REST authorization probe ${probe.name} does not match an OpenAPI operation`,
					);
				}
			}
		}
		const bar = CliManager.makeBar(
			apis.length,
			"Generating tests",
			BarType.COUNT,
		);

		try {
			for (const api of apis) {
				bar?.increment();

				const sub: TestsForMethod = out[api.rootPath] ?? {};
				out[api.rootPath] = sub;
				for (const test of this.makeTests(api, paths, refs)) {
					const tests = sub[test.api.method] ?? [];
					tests.push(test);
					sub[test.api.method] = limitVariations(tests);
				}
			}
		} finally {
			bar?.stop();
		}

		return out;
	}

	makeTests(
		api: Api,
		paths: PathsObject<string, any>,
		refs: References,
	): Test[] {
		const out: Test[] = [];

		const configuredSuites = this.configuration.suites ?? [];
		const suites = ["get", "head", "options"].includes(api.method.toLowerCase())
			? configuredSuites
			: removeValue(configuredSuites, TestSuites.rest_file_path);
		const validBodies = generateValidBodies(api.body, false, refs, suites);
		if (validBodies.length === 0) {
			validBodies.push({
				value: null,
				reasonOfInterest: "no body",
				pathOfInterest: ".",
				series: Series.ValidCornerCase,
			});
		}

		const bodySchema = resolveSchema(
			api.body.content?.["application/json"],
			refs,
		);
		const largeBodySuites =
			bodySchema?.type === TypeType.String && !bodySchema.format
				? suites
				: removeValue(suites, TestSuites.xlarge_payloads);
		const includeLargeBodies =
			suites.includes(TestSuites.large_payloads) ||
			(largeBodySuites.includes(TestSuites.xlarge_payloads) &&
				suites.includes(TestSuites.xlarge_payloads));
		const normalBodyValues = new Set(
			validBodies.map(({ value }) => safeStringify(value)),
		);
		const validLargeBodies = includeLargeBodies
			? generateValidBodies(api.body, true, refs, largeBodySuites)
					.filter(({ value }) => !normalBodyValues.has(safeStringify(value)))
					.map((value) => ({
						value,
						payloadSize: safeStringify(value.value).length,
					}))
					.sort((a, b) => b.payloadSize - a.payloadSize)
					.slice(0, 10)
					.map(({ value }) => value)
			: [];

		const invalidBodies = generateInvalidBodies(api.body, refs, suites);

		const path: PathItemObject<any> = paths[api.path];
		const pathEntry: (OperationObject<object> & SecuredPath) | undefined =
			path[api.method];
		if (!pathEntry) {
			throw new Error(`Missing API for ${api.method} ${api.path}`);
		}

		const inheritedParameters = (path.parameters ?? []) as ParameterObject[];
		const operationParameters = (pathEntry.parameters ??
			[]) as ParameterObject[];
		const parameters = [
			...inheritedParameters.filter(
				(parameter) =>
					!operationParameters.some(
						(operationParameter) =>
							operationParameter.name === parameter.name &&
							operationParameter.in === parameter.in,
					),
			),
			...operationParameters,
		];
		const queryParameters = this.extractParameter("query", parameters, refs);
		const pathParameterValues = this.extractParameter("path", parameters, refs);

		const validQueryParameterVariations = queryParameters.map((param) => {
			return makeValid(param, {
				parameterLocation: ParameterLocation.Query,
				refs,
				suites: removeValue(suites, TestSuites.xlarge_payloads),
			});
		});
		const invalidQueryParameterVariations = queryParameters.map((param) => {
			return makeInvalid(param, {
				parameterLocation: ParameterLocation.Query,
				refs,
				suites: removeValue(suites, TestSuites.xlarge_payloads),
			});
		});

		const validPathParameterVariations = pathParameterValues.map((param) => {
			return makeValid(param, {
				parameterLocation: ParameterLocation.Path,
				refs,
				suites: removeValue(suites, TestSuites.xlarge_payloads),
			});
		});
		const invalidPathParameterVariations = pathParameterValues.map((param) => {
			return makeInvalid(param, {
				parameterLocation: ParameterLocation.Path,
				refs,
				suites: removeValue(suites, TestSuites.xlarge_payloads),
			});
		});

		const postureApi =
			this.configuration.suites.includes(TestSuites.rest_security_posture) &&
			["GET", "HEAD", "OPTIONS"].includes(api.method.toUpperCase())
				? {
						...api,
						requestHeaders: {
							...api.requestHeaders,
							Origin: "https://trashpanda-probe.invalid",
						},
					}
				: api;
		const testParameters: TestGeneratorParameters = {
			api: postureApi,
			validBodies,
			validLargeBodies,
			invalidBodies,
			validQueryParameterVariations,
			invalidQueryParameterVariations,
			validPathParameterVariations,
			invalidPathParameterVariations,
		};

		let index = 0;

		if (this.configuration.hasAuth) {
			index = addAuthTests(index, out, testParameters, this.configuration);
		}
		index = addRestAuthorizationTests(index, out, api, this.configuration);
		index = addRestRoleScopeTests(
			index,
			out,
			api,
			this.configuration,
			validQueryParameterVariations,
			validPathParameterVariations,
		);
		index = addRestRateLimitTests(
			index,
			out,
			api,
			this.configuration,
			validQueryParameterVariations,
			validPathParameterVariations,
			validBodies,
		);
		index = addValidDataTests(index, out, testParameters, this.configuration);
		index = addInvalidDataTests(index, out, testParameters, this.configuration);
		addInvalidBodiesTests(index, out, testParameters, this.configuration);
		addMalformedRequestTests(index, out, testParameters, this.configuration);

		if (out.length === 0) {
			CliManager.warn(
				`Generated ${out.length} tests for ${api.method} ${api.path}`,
			);
		}
		return out;
	}

	private checkSkipApi(skips: string[], name: string): boolean {
		for (const skip of skips) {
			if (skip.trim().length === 0) {
				continue;
			}

			if (name.includes(skip)) {
				return false;
			}
		}
		return true;
	}

	private checkIncludeApi(includes: string[], name: string): boolean {
		if (includes.length === 0) {
			return true;
		}
		for (const match of includes) {
			if (name.includes(match)) {
				return true;
			}
		}
		return false;
	}

	private apiMatch(name: string, args: string[]): boolean {
		if (!this.checkSkipApi(this.configuration.skip ?? [], name)) {
			return false;
		}

		if (args.length > 0) {
			return args.some((arg) => name.includes(arg));
		}

		return this.checkIncludeApi(this.configuration.match ?? [], name);
	}

	private extractApis(
		paths: PathsObject<string, any>,
		refs: References,
		args: string[],
		globalSecurity: OpenAPIV3.SecurityRequirementObject[],
		securitySchemes: Record<
			string,
			OpenAPIV3.SecuritySchemeObject | OpenAPIV3.ReferenceObject
		>,
	): Api[] {
		const apiNames: string[] = Object.keys(paths);
		apiNames.sort();

		const apis: Api[] = [];
		for (const name of apiNames) {
			const item: PathItemObject<object> = paths[name];

			if (!this.apiMatch(name, args)) {
				continue;
			}
			if ("x-roles" in (item as Record<string, unknown>)) {
				throw new Error(
					`x-roles is supported only on OpenAPI operations, not path items (${name})`,
				);
			}

			const allowedMethods = Object.values(HttpMethods)
				.filter((candidate) => item[candidate])
				.map((candidate) => candidate.toUpperCase());
			if (allowedMethods.includes("GET") && !allowedMethods.includes("HEAD")) {
				allowedMethods.push("HEAD");
			}

			for (const method of Object.values(HttpMethods)) {
				const pathEntry: OperationObject<object> | undefined = item[method];
				if (pathEntry) {
					const security = pathEntry.security ?? globalSecurity;
					const entry = pathEntry as ExtendedAPI;
					const operationName = `${method.toUpperCase()} ${name}`;
					const requiredRoles = requiredOpenApiRoles(entry, operationName);
					assertBearerSecurity(
						security,
						securitySchemes,
						`${method.toUpperCase()} ${name}`,
					);
					const oauthScopeAlternatives = scopeAlternatives(
						security,
						securitySchemes,
					);
					const body = prepareBody(
						pathEntry.requestBody as OpenAPIV3.RequestBodyObject,
						refs,
						`${method.toUpperCase()} ${name}`,
					);

					const headers = security.flatMap((requirement) =>
						Object.keys(requirement).map(() => "Authorization"),
					);

					const possibleStatuses = Object.keys(pathEntry.responses);
					const responseContracts = prepareResponseContracts(
						pathEntry.responses as Record<string, unknown>,
						refs,
					);

					let duration = 300;
					if (entry["x-duration"]) {
						duration = entry["x-duration"];
					}

					apis.push({
						possibleStatuses,
						responseContracts,
						allowedMethods,
						path: name,
						rootPath: name,
						method,
						body: body,
						duration,
						securityHeaders: headers,
						requiredRoles,
						oauthScopeAlternatives,
						resolvedQueryParameters: {},
						resolvedPathParameters: {},
					});
				}
			}
		}
		return apis;
	}

	private extractParameter(
		type: string,
		parameters: ParameterObject[],
		refs: References,
	): ParameterDescription[] {
		const out: ParameterDescription[] = [];
		for (const parameter of parameters) {
			if (parameter.in === type) {
				const value = resolveSchema(
					parameter.schema as ReferenceDescription,
					refs,
				);
				if (value) {
					out.push({
						in: parameter.in,
						name: parameter.name,
						required: parameter.required,
						style: parameter.style,
						explode: parameter.explode,
						schema: value,
					});
				}
			}
		}
		return out;
	}
}

function requiredOpenApiRoles(
	operation: ExtendedAPI,
	operationName: string,
): string[] {
	const value = operation["x-roles"];
	if (value === undefined) return [];
	if (
		!Array.isArray(value) ||
		value.some((role) => typeof role !== "string" || !role.trim()) ||
		new Set(value).size !== value.length
	) {
		throw new Error(
			`Unsupported x-roles shape for ${operationName}; expected an array of unique non-empty role names`,
		);
	}
	return value;
}

function scopeAlternatives(
	requirements: OpenAPIV3.SecurityRequirementObject[],
	schemes: Record<
		string,
		OpenAPIV3.SecuritySchemeObject | OpenAPIV3.ReferenceObject
	>,
): string[][] {
	if (requirements.length === 0) return [[]];
	return requirements.map((requirement) => {
		const scopes: string[] = [];
		for (const [name, requested] of Object.entries(requirement)) {
			const scheme = schemes[name];
			if (scheme && !("$ref" in scheme) && scheme.type === "oauth2") {
				scopes.push(...requested);
			}
		}
		return [...new Set(scopes)];
	});
}

export function assertBearerSecurity(
	requirements: OpenAPIV3.SecurityRequirementObject[],
	schemes: Record<
		string,
		OpenAPIV3.SecuritySchemeObject | OpenAPIV3.ReferenceObject
	>,
	operation: string,
): void {
	for (const requirement of requirements) {
		for (const [name, requestedScopes] of Object.entries(requirement)) {
			const scheme = schemes[name];
			if (!scheme || "$ref" in scheme) {
				throw new Error(
					`Unsupported security scheme ${name} for ${operation}; only HTTP bearer and OAuth2 are supported`,
				);
			}
			if (scheme.type === "http" && scheme.scheme.toLowerCase() === "bearer") {
				if (requestedScopes.length > 0) {
					throw new Error(
						`HTTP bearer security scheme ${name} cannot declare OAuth2 scopes for ${operation}`,
					);
				}
				continue;
			}
			if (scheme.type !== "oauth2") {
				throw new Error(
					`Unsupported security scheme ${name} for ${operation}; only HTTP bearer and OAuth2 are supported`,
				);
			}
			const declaredScopes = new Set(
				Object.values(scheme.flows ?? {}).flatMap((flow) =>
					flow ? Object.keys(flow.scopes) : [],
				),
			);
			for (const scope of requestedScopes) {
				if (!declaredScopes.has(scope)) {
					throw new Error(
						`Undeclared OAuth2 scope ${scope} in ${operation} security requirement ${name}`,
					);
				}
			}
		}
	}
}

export function assertSupportedRequestMediaTypes(
	content: Record<string, unknown> | undefined,
	operation: string,
): void {
	if (
		content &&
		Object.keys(content).length > 0 &&
		!content["application/json"]
	) {
		throw new Error(
			`Unsupported request media type for ${operation}; only application/json is supported`,
		);
	}
}

function prepareBody(
	request: OpenAPIV3.RequestBodyObject | undefined,
	refs: References,
	operation: string,
): MediaTypeDescription {
	const bodyContent: Record<string, TypeDescription | undefined> = {};
	const body: MediaTypeDescription = {
		content: bodyContent,
	};

	const content = request?.content;

	assertSupportedRequestMediaTypes(content, operation);

	if (content) {
		for (const [media, type] of Object.entries(content)) {
			bodyContent[media] = resolveSchema(
				type.schema as ReferenceDescription,
				refs,
			);
		}
	}

	return body;
}
