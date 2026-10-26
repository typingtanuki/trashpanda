import fs from "node:fs";
import {
	buildClientSchema,
	buildSchema,
	getIntrospectionQuery,
	getNamedType,
	isEnumType,
	isInputObjectType,
	isInterfaceType,
	isListType,
	isNonNullType,
	isObjectType,
	isScalarType,
	isUnionType,
	parse,
	validate,
	validateSchema,
	type GraphQLInputType,
	type GraphQLOutputType,
	type GraphQLSchema,
	type IntrospectionQuery,
	type SelectionSetNode,
} from "graphql";

import { MAX_PAYLOAD } from "../generators/utils/filter-payload-size";
import { makeValidValues } from "../generators/valid-generator";
import { ParameterLocation } from "../generators/generator-configuration";
import { Series } from "../generators/series";
import { References } from "../schema/references";
import { HttpMethods } from "../schema/http-methods";
import { TypeType, type TypeDescription } from "../schema/type-description";
import type { Api } from "../utils/api";
import { safeStringify } from "../utils/safe-stringify";
import {
	TestSuites,
	type TrashPandaConfiguration,
} from "../utils/configurator";
import { CliManager } from "../utils/cli-manager";
import type { ApiInfo, Test, TestsForApi } from "../utils/types";
import { checkGraphQL } from "./graphql-checker";
import { getToken } from "../utils/rest-token";

interface GraphQLArgumentInfo {
	name: string;
	type: GraphQLInputType;
	values: Array<{
		value: unknown;
		reasonOfInterest: string;
		pathOfInterest: string;
		series: string;
	}>;
}

interface GraphQLOperationInfo {
	kind: "query" | "mutation";
	fieldName: string;
	query: string;
	invalidQuery: string;
	outputType: GraphQLOutputType;
	arguments: GraphQLArgumentInfo[];
}

export class GraphQLManager {
	private readonly operations = new Map<string, GraphQLOperationInfo>();
	private schema?: GraphQLSchema;
	private schemaDiscoveryApiPath?: string;
	private schemaMutationApiPath?: string;

	constructor(private readonly configuration: TrashPandaConfiguration) {}

	async scanApis(args: string[]): Promise<ApiInfo> {
		this.schema = await this.loadSchema();
		this.schemaDiscoveryApiPath = undefined;
		this.schemaMutationApiPath = undefined;
		const schemaErrors = validateSchema(this.schema);
		if (schemaErrors.length) {
			throw new Error(
				`Invalid GraphQL schema: ${schemaErrors.map(({ message }) => message).join("; ")}`,
			);
		}

		if (this.configuration.suites.includes(TestSuites.graphql_authorization)) {
			this.validateAuthorizationProbes();
		}
		if (
			this.configuration.suites.includes(TestSuites.graphql_mutation_safety)
		) {
			this.validateMutationProbes();
		}

		const refs = new References(new Map<string, unknown>());
		const apis: Api[] = [];
		// Subscriptions use a persistent transport and need a separate executor.
		for (const [kind, rootType] of [
			["query", this.schema.getQueryType()],
			["mutation", this.schema.getMutationType()],
		] as const) {
			if (!rootType) continue;
			for (const [fieldName, field] of Object.entries(rootType.getFields())) {
				if (fieldName.startsWith("__")) continue;
				const name = `${kind}.${fieldName}`;
				if (!this.matches(name, args)) continue;
				const path = `/graphql/${name}`;
				const query = this.makeQuery(kind, fieldName, field.args, field.type);
				const invalidQuery = `${kind} TrashPandaInvalid { trashPandaUnknownField }`;
				const validationErrors = validate(this.schema, parse(query));
				if (validationErrors.length) {
					throw new Error(
						`Could not generate a valid GraphQL operation for ${name}: ${validationErrors.map(({ message }) => message).join("; ")}`,
					);
				}

				const argumentsInfo = field.args.map((argument) => {
					const values = makeValidValues(
						{
							name: argument.name,
							in: "body",
							required: isNonNullType(argument.type),
							schema: toInputDescription(argument.type),
						},
						{
							parameterLocation: ParameterLocation.Body,
							refs,
							suites: this.configuration.suites,
						},
						0,
					);
					if (values.length === 0) {
						values.push({
							value: sampleInputValue(argument.type),
							pathOfInterest: argument.name,
							reasonOfInterest: "GraphQL schema sample",
							series: Series.Valid,
						});
					}
					return {
						name: argument.name,
						type: argument.type,
						values,
					};
				});
				const api: Api = {
					path,
					rootPath: path,
					method: HttpMethods.POST,
					duration: 300,
					securityHeaders: this.configuration.hasAuth ? ["Authorization"] : [],
					possibleStatuses: ["200"],
					allowedMethods: ["POST"],
					requestHeaders: {
						accept: "application/graphql-response+json, application/json;q=0.9",
					},
					body: { content: { "application/json": { type: TypeType.Object } } },
					resolvedPathParameters: {},
					resolvedQueryParameters: {},
				};
				if (kind === "query" && !this.schemaDiscoveryApiPath) {
					this.schemaDiscoveryApiPath = path;
				}
				if (kind === "mutation" && !this.schemaMutationApiPath) {
					this.schemaMutationApiPath = path;
				}
				this.operations.set(path, {
					kind,
					fieldName,
					query,
					invalidQuery,
					outputType: field.type,
					arguments: argumentsInfo,
				});
				apis.push(api);
			}
		}

		CliManager.log(`Found ${apis.length} GraphQL operations...`);
		return { apis, refs, paths: {} as ApiInfo["paths"] };
	}

	prepare(apiInfo: ApiInfo): TestsForApi {
		const tests: TestsForApi = {};
		for (const api of apiInfo.apis) {
			const operation = this.operations.get(api.path);
			if (!operation)
				throw new Error(`Missing GraphQL operation for ${api.path}`);
			const validVariables = this.variablesFor(operation, 0);
			const cases: Test[] = [];
			const variationCount = Math.max(
				1,
				...operation.arguments.map((argument) => argument.values.length),
			);
			const reservedTests =
				operation.arguments.length +
				1 +
				(this.configuration.hasAuth && operation.kind === "query" ? 4 : 0) +
				(this.configuration.suites.includes(TestSuites.malformed_requests)
					? 2
					: 0);
			const validTestLimit = Math.max(1, 6000 - reservedTests);
			for (let i = 0; i < Math.min(variationCount, validTestLimit); i++) {
				const variables = this.variablesFor(operation, i);
				if (
					safeStringify({ query: operation.query, variables }).length >=
					MAX_PAYLOAD
				) {
					continue;
				}
				cases.push(
					this.makeTest(
						api,
						`${i + 1} Valid GraphQL data`,
						operation.query,
						variables,
						false,
					),
				);
			}

			for (const argument of operation.arguments) {
				const invalidValue = invalidInputValue(argument.type);
				if (!invalidValue.supported) continue;
				const variables = {
					...validVariables,
					[argument.name]: invalidValue.value,
				};
				cases.push(
					this.makeTest(
						api,
						`Invalid GraphQL variable ${argument.name}`,
						operation.query,
						variables,
						true,
					),
				);
			}
			cases.push(
				this.makeTest(
					api,
					"Unknown GraphQL field is rejected",
					operation.invalidQuery,
					{},
					true,
				),
			);

			if (this.configuration.hasAuth && operation.kind === "query") {
				cases.push(
					this.makeTest(
						api,
						"Missing GraphQL auth token",
						operation.query,
						validVariables,
						true,
						"",
					),
					this.makeTest(
						api,
						"Invalid GraphQL auth token",
						operation.query,
						validVariables,
						true,
						"Not a token",
					),
					this.makeTest(
						api,
						"Truncated GraphQL auth token",
						operation.query,
						validVariables,
						true,
						(token) => token.slice(0, -1),
					),
					this.makeTest(
						api,
						"Expanded GraphQL auth token",
						operation.query,
						validVariables,
						true,
						(token) => `${token}zz`,
					),
				);
			}

			if (this.configuration.suites.includes(TestSuites.malformed_requests)) {
				for (const [name, raw] of [
					["Malformed GraphQL JSON", '{"query":'],
					["Malformed GraphQL document", JSON.stringify({ query: "query {" })],
				]) {
					cases.push(this.makeRawTest(api, name, raw));
				}
			}

			if (
				this.configuration.suites.includes(
					TestSuites.graphql_injection_errors,
				) &&
				operation.kind === "query"
			) {
				for (const [label, payload] of [
					["SQL-like", "' OR '1'='1' --"],
					["NoSQL-like", '{"$ne":null}'],
					["command-separator", ";"],
					["template-like", "{{7*7}}"],
				] as const) {
					const variables = { ...validVariables };
					let changed = false;
					for (const argument of operation.arguments) {
						const probe = injectionProbeValue(
							argument.type,
							variables[argument.name],
							payload,
						);
						if (probe.changed) {
							variables[argument.name] = probe.value;
							changed = true;
						}
					}
					if (changed) {
						cases.push(
							this.makeObservationTest(
								api,
								`GraphQL ${label} injection/error observation`,
								{ query: operation.query, variables },
								"injection",
							),
						);
					}
				}
			}

			if (
				this.configuration.suites.includes(
					TestSuites.graphql_resource_exhaustion,
				) &&
				operation.kind === "query"
			) {
				const amountDepth = 8;
				if (hasNestedObjectField(operation.outputType, amountDepth)) {
					cases.push(
						this.makeTest(
							api,
							`GraphQL selection depth over ${amountDepth} is rejected`,
							this.makeQuery(
								operation.kind,
								operation.fieldName,
								operation.arguments,
								operation.outputType,
								amountDepth,
							),
							validVariables,
							true,
						),
					);
				}
				for (const argument of operation.arguments) {
					const probe = amountProbeValue(
						argument.type,
						validVariables[argument.name],
						argument.name,
					);
					if (probe.changed) {
						const variables = {
							...validVariables,
							[argument.name]: probe.value,
						};
						cases.push(
							this.makeTest(
								api,
								`GraphQL ${argument.name} amount above 1000 is rejected`,
								operation.query,
								variables,
								true,
							),
						);
					}
				}
			}

			if (
				this.configuration.suites.includes(TestSuites.graphql_batching) &&
				operation.kind === "query"
			) {
				cases.push(
					this.makeTest(
						api,
						"GraphQL alias amplification over 10 fields is rejected",
						this.makeQuery(
							operation.kind,
							operation.fieldName,
							operation.arguments,
							operation.outputType,
							2,
							10,
						),
						validVariables,
						true,
					),
					this.makeBatchTest(api, operation, validVariables),
				);
			}

			if (
				this.configuration.suites.includes(
					TestSuites.graphql_mutation_safety,
				) &&
				api.path === this.schemaMutationApiPath
			) {
				for (const probe of this.configuration.graphqlMutationProbes ?? []) {
					cases.push(this.makeMutationProbeTest(api, probe));
				}
			}

			if (
				this.configuration.suites.includes(TestSuites.graphql_authorization) &&
				api.path === this.schemaDiscoveryApiPath
			) {
				for (const probe of this.configuration.graphqlAuthorizationProbes ??
					[]) {
					cases.push(
						this.makeTest(
							api,
							`GraphQL authorization ${probe.name} (${probe.identity})`,
							probe.query,
							probe.variables ?? {},
							probe.expected === "reject",
							probe.identity === "anonymous" ? "" : undefined,
						),
					);
				}
			}

			if (
				this.configuration.suites.includes(
					TestSuites.graphql_schema_discovery,
				) &&
				api.path === this.schemaDiscoveryApiPath
			) {
				cases.push(
					this.makeObservationTest(
						api,
						"GraphQL introspection visibility",
						{
							query:
								"query TrashPandaIntrospectionProbe { __schema { queryType { name } types { name } } }",
						},
						"schema",
					),
				);
				const nearMiss = operation.fieldName.slice(0, -1);
				if (nearMiss.length >= 3) {
					cases.push(
						this.makeObservationTest(
							api,
							"GraphQL field suggestion visibility",
							{ query: `query TrashPandaSuggestionProbe { ${nearMiss} }` },
							"suggestion",
						),
					);
				}
			}

			if (!cases.some(({ expectSuccess }) => expectSuccess)) {
				CliManager.warn(
					`No bounded valid GraphQL request generated for ${api.path}`,
				);
			}
			tests[api.rootPath] = { post: cases.slice(0, 6000) };
		}
		return tests;
	}

	private makeTest(
		api: Api,
		name: string,
		query: string,
		variables: Record<string, unknown>,
		expectErrors: boolean,
		token?: string | ((runnerToken: string) => string),
	): Test {
		const request = { query, variables };
		const body = {
			value: request,
			pathOfInterest: ".",
			reasonOfInterest: name,
			series: expectErrors ? Series.Invalid : Series.Valid,
		};
		return {
			api,
			name,
			expectSuccess: !expectErrors,
			executor: (runnerToken) =>
				checkGraphQL(
					api,
					typeof token === "function"
						? token(runnerToken)
						: (token ?? runnerToken),
					request,
					body,
					expectErrors,
					this.configuration,
				),
			errors: [],
		};
	}

	private makeBatchTest(
		api: Api,
		operation: GraphQLOperationInfo,
		variables: Record<string, unknown>,
	): Test {
		const request = Array.from({ length: 3 }, () => ({
			query: operation.query,
			variables,
		}));
		const name = "GraphQL batch over 2 operations is rejected";
		const body = {
			value: request,
			pathOfInterest: ".",
			reasonOfInterest: name,
			series: Series.Invalid,
		};
		return {
			api,
			name,
			expectSuccess: false,
			executor: (token) =>
				checkGraphQL(api, token, request, body, true, this.configuration),
			errors: [],
		};
	}

	private makeMutationProbeTest(
		api: Api,
		probe: NonNullable<
			TrashPandaConfiguration["graphqlMutationProbes"]
		>[number],
	): Test {
		const request = { query: probe.query, variables: probe.variables ?? {} };
		const verifyRequest = {
			query: probe.verifyQuery,
			variables: probe.verifyVariables ?? {},
		};
		const name = `GraphQL mutation safety ${probe.name} (${probe.identity})`;
		const mutationBody = {
			value: request,
			pathOfInterest: ".",
			reasonOfInterest: name,
			series: Series.Valid,
		};
		const verifyBody = {
			...mutationBody,
			value: verifyRequest,
			reasonOfInterest: `${name} state verification`,
		};
		return {
			api,
			name,
			expectSuccess: true,
			executor: async (runnerToken) => {
				const token = probe.identity === "anonymous" ? "" : runnerToken;
				const before = await checkGraphQL(
					api,
					token,
					verifyRequest,
					verifyBody,
					false,
					this.configuration,
				);
				if (before.cause) return { ...before, body: mutationBody };
				const beforeAgain = await checkGraphQL(
					api,
					token,
					verifyRequest,
					verifyBody,
					false,
					this.configuration,
				);
				if (beforeAgain.cause) return { ...beforeAgain, body: mutationBody };
				const initialState = graphQLData(before.responseText);
				if (
					safeStringify(initialState) !==
					safeStringify(graphQLData(beforeAgain.responseText))
				) {
					return {
						...beforeAgain,
						cause:
							"Read-only state query produced different results before mutation",
						body: mutationBody,
					};
				}
				const mutation = await checkGraphQL(
					api,
					token,
					request,
					mutationBody,
					probe.expected === "reject",
					this.configuration,
				);
				if (mutation.cause) return { ...mutation, body: mutationBody };
				const after = await checkGraphQL(
					api,
					token,
					verifyRequest,
					verifyBody,
					false,
					this.configuration,
				);
				if (after.cause) return { ...after, body: mutationBody };
				const changed =
					safeStringify(initialState) !==
					safeStringify(graphQLData(after.responseText));
				const violated = probe.expected === "allow" ? !changed : changed;
				return {
					...after,
					cause: violated
						? probe.expected === "allow"
							? "Expected the authorized mutation to change the verified state"
							: "The rejected mutation changed the verified state"
						: null,
					body: mutationBody,
				};
			},
			errors: [],
		};
	}

	private validateAuthorizationProbes(): void {
		for (const probe of this.configuration.graphqlAuthorizationProbes ?? []) {
			let document: ReturnType<typeof parse>;
			try {
				document = parse(probe.query);
			} catch {
				throw new Error(
					`Invalid GraphQL authorization probe ${probe.name}: malformed document`,
				);
			}
			const operations = document.definitions.filter(
				(definition) => definition.kind === "OperationDefinition",
			);
			const operation = operations[0];
			if (
				document.definitions.length !== 1 ||
				operations.length !== 1 ||
				!operation ||
				operation.operation !== "query"
			) {
				throw new Error(
					`GraphQL authorization probe ${probe.name} must contain exactly one read-only query`,
				);
			}
			if (authorizationProbeShapeError(operation.selectionSet)) {
				throw new Error(
					`GraphQL authorization probe ${probe.name} exceeds the query depth/size limits`,
				);
			}
			const variables = probe.variables ?? {};
			if (safeStringify({ query: probe.query, variables }).length > 16_384) {
				throw new Error(
					`GraphQL authorization probe ${probe.name} exceeds the 16 KiB request limit`,
				);
			}
			const errors = validate(this.schema as GraphQLSchema, document);
			if (errors.length) {
				throw new Error(
					`Invalid GraphQL authorization probe ${probe.name}: ${errors.map(({ message }) => message).join("; ")}`,
				);
			}
		}
	}

	private validateMutationProbes(): void {
		if (!this.configuration.graphqlMutationsEnabled) {
			throw new Error(
				"GraphQL mutation safety probes require graphqlMutationsEnabled=true",
			);
		}
		for (const probe of this.configuration.graphqlMutationProbes ?? []) {
			this.validateProbeDocument(
				probe.name,
				probe.query,
				"mutation",
				probe.variables,
			);
			this.validateProbeDocument(
				`${probe.name} state query`,
				probe.verifyQuery,
				"query",
				probe.verifyVariables,
			);
		}
	}

	private validateProbeDocument(
		name: string,
		query: string,
		kind: "query" | "mutation",
		variables?: Record<string, unknown>,
	): void {
		let document: ReturnType<typeof parse>;
		try {
			document = parse(query);
		} catch {
			throw new Error(`Invalid GraphQL probe ${name}: malformed document`);
		}
		const operation = document.definitions[0];
		if (
			document.definitions.length !== 1 ||
			operation?.kind !== "OperationDefinition" ||
			operation.operation !== kind
		) {
			throw new Error(
				`GraphQL probe ${name} must contain exactly one ${kind} operation`,
			);
		}
		if (
			authorizationProbeShapeError(operation.selectionSet) ||
			safeStringify({ query, variables: variables ?? {} }).length > 16_384
		) {
			throw new Error(
				`GraphQL probe ${name} exceeds the 16 KiB/depth/size limits`,
			);
		}
		const errors = validate(this.schema as GraphQLSchema, document);
		if (errors.length) {
			throw new Error(
				`Invalid GraphQL probe ${name}: ${errors.map(({ message }) => message).join("; ")}`,
			);
		}
	}

	private makeObservationTest(
		api: Api,
		name: string,
		request: unknown,
		kind: "schema" | "suggestion" | "injection",
	): Test {
		const body = {
			value: request,
			pathOfInterest: ".",
			reasonOfInterest: name,
			series: Series.Valid,
		};
		return {
			api,
			name,
			expectSuccess: true,
			executor: (token) =>
				checkGraphQL(
					api,
					token,
					request,
					body,
					"observe",
					this.configuration,
					false,
					kind,
				),
			errors: [],
		};
	}

	private makeRawTest(api: Api, name: string, rawBody: string): Test {
		const body = {
			value: rawBody,
			pathOfInterest: ".",
			reasonOfInterest: name,
			series: Series.Invalid,
		};
		return {
			api,
			name,
			expectSuccess: false,
			executor: (token) =>
				checkGraphQL(api, token, rawBody, body, true, this.configuration, true),
			errors: [],
		};
	}

	private variablesFor(
		operation: GraphQLOperationInfo,
		index: number,
	): Record<string, unknown> {
		return Object.fromEntries(
			operation.arguments.map((argument) => [
				argument.name,
				argument.values[index % argument.values.length]?.value,
			]),
		);
	}

	private makeQuery(
		kind: "query" | "mutation",
		fieldName: string,
		args: readonly { name: string; type: GraphQLInputType }[],
		outputType: GraphQLOutputType,
		selectionDepth = 2,
		aliasCount = 1,
	): string {
		const operationName = `TrashPanda${kind === "query" ? "Query" : "Mutation"}${fieldName}`;
		const definitions = args
			.map(({ name, type }) => `$${name}: ${type}`)
			.join(", ");
		const argumentsList = args
			.map(({ name }) => `${name}: $${name}`)
			.join(", ");
		const variables = definitions ? `(${definitions})` : "";
		const callArguments = argumentsList ? `(${argumentsList})` : "";
		const field = `${fieldName}${callArguments}${selectionSet(outputType, 0, selectionDepth, selectionDepth > 2)}`;
		const selections = Array.from({ length: aliasCount }, (_, index) =>
			aliasCount === 1 ? field : `alias${index}: ${field}`,
		).join(" ");
		return `${kind} ${operationName}${variables} { ${selections} }`;
	}

	private async loadSchema(): Promise<GraphQLSchema> {
		if (this.configuration.introspectSchema) {
			const token = this.configuration.hasAuth
				? await getToken(this.configuration)
				: "";
			let response: Response;
			try {
				response = await fetch(this.configuration.api, {
					method: "POST",
					headers: {
						accept: "application/graphql-response+json, application/json",
						"content-type": "application/json",
						...(token ? { authorization: token } : {}),
					},
					body: JSON.stringify({ query: getIntrospectionQuery() }),
					signal: AbortSignal.timeout(30_000),
				});
			} catch {
				throw new Error(
					"GraphQL schema introspection request failed (network or timeout error)",
				);
			}
			if (!response.ok) {
				throw new Error(
					`GraphQL schema introspection failed with HTTP ${response.status}`,
				);
			}
			const reader = response.body?.getReader();
			const chunks: Uint8Array[] = [];
			let size = 0;
			while (reader) {
				const { done, value } = await reader.read();
				if (done) break;
				size += value.byteLength;
				if (size > 10 * 1024 * 1024) {
					await reader.cancel();
					throw new Error(
						"GraphQL schema introspection response exceeds 10 MiB",
					);
				}
				chunks.push(value);
			}
			let payload: {
				data?: IntrospectionQuery;
				errors?: Array<{ message?: string }>;
			};
			try {
				payload = JSON.parse(new TextDecoder().decode(Buffer.concat(chunks)));
			} catch {
				throw new Error("GraphQL schema introspection returned invalid JSON");
			}
			if (!payload || typeof payload !== "object") {
				throw new Error(
					"GraphQL schema introspection returned an invalid response",
				);
			}
			if (payload.errors?.length || !payload.data) {
				const detail = payload.errors
					?.map(({ message }) => message)
					.filter(Boolean)
					.join("; ");
				throw new Error(
					`GraphQL schema introspection was rejected${detail ? `: ${detail}` : ""}`,
				);
			}
			try {
				return buildClientSchema(payload.data);
			} catch {
				throw new Error(
					"GraphQL endpoint returned an invalid introspection schema",
				);
			}
		}

		if (!this.configuration.schema) {
			throw new Error(
				"GraphQL protocol requires a local SDL schema path or endpoint introspection",
			);
		}
		return buildSchema(fs.readFileSync(this.configuration.schema, "utf8"));
	}

	private matches(name: string, args: string[]): boolean {
		if (
			(this.configuration.skip ?? []).some(
				(skip) => skip && name.includes(skip),
			)
		) {
			return false;
		}
		const filters = args.length ? args : (this.configuration.match ?? []);
		return (
			filters.length === 0 || filters.some((filter) => name.includes(filter))
		);
	}
}

function graphQLData(responseText: string): unknown {
	try {
		const response = JSON.parse(responseText);
		return response && typeof response === "object" && "data" in response
			? response.data
			: undefined;
	} catch {
		return undefined;
	}
}

function toInputDescription(
	type: GraphQLInputType,
	depth = 0,
	ancestors = new Set<string>(),
): TypeDescription {
	if (isNonNullType(type)) {
		return {
			...toInputDescription(type.ofType, depth, ancestors),
			nullable: false,
		};
	}
	if (isListType(type)) {
		return {
			type: TypeType.Array,
			items: toInputDescription(type.ofType, depth + 1, ancestors),
			nullable: true,
		};
	}

	const named = getNamedType(type);
	if (isScalarType(named)) {
		const typeByName: Record<string, TypeType> = {
			Boolean: TypeType.Boolean,
			Float: TypeType.Number,
			ID: TypeType.String,
			Int: TypeType.Integer,
			String: TypeType.String,
		};
		const schema: TypeDescription = {
			type: typeByName[named.name] ?? TypeType.String,
			nullable: true,
		};
		if (named.name === "Int") {
			schema.minimum = -2_147_483_648;
			schema.maximum = 2_147_483_647;
		}
		return schema;
	}
	if (isEnumType(named)) {
		return {
			type: TypeType.String,
			enum: named.getValues().map(({ name }) => name),
			nullable: true,
		};
	}
	if (isInputObjectType(named)) {
		if (depth >= 4 || ancestors.has(named.name)) {
			return { type: TypeType.Object, properties: {}, nullable: true };
		}
		const nested = new Set(ancestors).add(named.name);
		return {
			type: TypeType.Object,
			nullable: true,
			properties: Object.fromEntries(
				Object.entries(named.getFields()).map(([name, field]) => [
					name,
					toInputDescription(field.type, depth + 1, nested),
				]),
			),
		};
	}
	return { type: TypeType.Unknown, nullable: true };
}

function sampleInputValue(type: GraphQLInputType): unknown {
	if (isNonNullType(type)) return sampleInputValue(type.ofType);
	if (isListType(type)) return [sampleInputValue(type.ofType)];
	const named = getNamedType(type);
	if (isEnumType(named)) return named.getValues()[0]?.name;
	if (isInputObjectType(named)) {
		return Object.fromEntries(
			Object.entries(named.getFields())
				.filter(([, field]) => isNonNullType(field.type))
				.map(([name, field]) => [name, sampleInputValue(field.type)]),
		);
	}
	if (isScalarType(named)) {
		if (named.name === "Boolean") return true;
		if (named.name === "Int") return 1;
		if (named.name === "Float") return 1.5;
		return "test";
	}
	return null;
}

function invalidInputValue(type: GraphQLInputType): {
	supported: boolean;
	value?: unknown;
} {
	const named = getNamedType(type);
	if (isInputObjectType(named))
		return { supported: true, value: "not-an-object" };
	if (isListType(type)) return { supported: true, value: { not: "a-list" } };
	if (
		isEnumType(named) ||
		(isScalarType(named) &&
			["Boolean", "Float", "ID", "Int", "String"].includes(named.name))
	) {
		return { supported: true, value: { not: "a-scalar" } };
	}
	return { supported: false };
}

function selectionSet(
	type: GraphQLOutputType,
	depth: number,
	maxDepth = 2,
	narrow = false,
): string {
	const named = getNamedType(type);
	if (isScalarType(named) || isEnumType(named)) return "";
	if (depth >= maxDepth || isUnionType(named) || isInterfaceType(named)) {
		return " { __typename }";
	}
	if (!isObjectType(named)) return "";

	const fields = Object.entries(named.getFields()).filter(
		([name, field]) =>
			!name.startsWith("__") &&
			!field.args.some(
				(argument) =>
					isNonNullType(argument.type) && argument.defaultValue === undefined,
			),
	);
	if (narrow) {
		const nestedFields = fields
			.filter(([, field]) => isObjectType(getNamedType(field.type)))
			.sort(
				([, a], [, b]) =>
					maxNestedDepth(b.type, maxDepth - depth - 1) -
					maxNestedDepth(a.type, maxDepth - depth - 1),
			);
		const [name, field] = nestedFields[0] ?? [];
		return name && field
			? ` { __typename ${name}${selectionSet(field.type, depth + 1, maxDepth, true)} }`
			: " { __typename }";
	}
	const selected = fields
		.slice(0, 8)
		.map(([name, field]) => `${name}${selectionSet(field.type, depth + 1)}`);
	return ` { __typename${selected.length ? ` ${selected.join(" ")}` : ""} }`;
}

function maxNestedDepth(type: GraphQLOutputType, remaining: number): number {
	const named = getNamedType(type);
	if (remaining <= 0 || !isObjectType(named)) return 0;
	return Math.max(
		0,
		...Object.values(named.getFields())
			.filter(
				(field) =>
					!field.args.some(
						(argument) =>
							isNonNullType(argument.type) &&
							argument.defaultValue === undefined,
					),
			)
			.map(
				(field) =>
					(isObjectType(getNamedType(field.type)) ? 1 : 0) +
					maxNestedDepth(field.type, remaining - 1),
			),
	);
}

function hasNestedObjectField(type: GraphQLOutputType, depth: number): boolean {
	return maxNestedDepth(type, depth) >= depth;
}

function authorizationProbeShapeError(
	selectionSet: SelectionSetNode,
	depth = 0,
	counts = { fields: 0, aliases: 0 },
): boolean {
	if (depth > 16) return true;
	for (const selection of selectionSet.selections) {
		if (selection.kind === "FragmentSpread") return true;
		if (selection.kind === "Field") {
			counts.fields += 1;
			if (selection.alias) counts.aliases += 1;
			if (counts.fields > 100 || counts.aliases > 20) return true;
		}
		if (
			(selection.kind === "Field" || selection.kind === "InlineFragment") &&
			selection.selectionSet &&
			authorizationProbeShapeError(selection.selectionSet, depth + 1, counts)
		) {
			return true;
		}
	}
	return false;
}

function injectionProbeValue(
	type: GraphQLInputType,
	value: unknown,
	payload: string,
	depth = 0,
): { changed: boolean; value: unknown } {
	if (depth >= 4) return { changed: false, value };
	if (isNonNullType(type)) {
		return injectionProbeValue(type.ofType, value, payload, depth + 1);
	}
	if (isListType(type)) {
		const values = Array.isArray(value)
			? value
			: [sampleInputValue(type.ofType)];
		let changed = false;
		const items = values.map((item) => {
			const probe = injectionProbeValue(type.ofType, item, payload, depth + 1);
			changed ||= probe.changed;
			return probe.value;
		});
		return { changed, value: items };
	}
	const named = getNamedType(type);
	if (isScalarType(named) && ["String", "ID"].includes(named.name)) {
		return { changed: true, value: payload };
	}
	if (!isInputObjectType(named)) return { changed: false, value };
	const input =
		value && typeof value === "object"
			? (value as Record<string, unknown>)
			: {};
	let changed = false;
	const result = { ...input };
	for (const [name, field] of Object.entries(named.getFields())) {
		const probe = injectionProbeValue(
			field.type,
			input[name],
			payload,
			depth + 1,
		);
		if (probe.changed) {
			result[name] = probe.value;
			changed = true;
		}
	}
	return { changed, value: result };
}

function amountProbeValue(
	type: GraphQLInputType,
	value: unknown,
	fieldName: string,
): { changed: boolean; value: unknown } {
	if (isNonNullType(type)) {
		return amountProbeValue(type.ofType, value, fieldName);
	}
	if (isListType(type)) return { changed: false, value };
	const named = getNamedType(type);
	const amountFields = new Set([
		"count",
		"first",
		"last",
		"limit",
		"pageSize",
		"take",
	]);
	if (
		amountFields.has(fieldName) &&
		isScalarType(named) &&
		named.name === "Int"
	) {
		return { changed: true, value: 1001 };
	}
	if (!isInputObjectType(named)) return { changed: false, value };
	const input =
		value && typeof value === "object"
			? (value as Record<string, unknown>)
			: {};
	let changed = false;
	const result = { ...input };
	for (const [name, field] of Object.entries(named.getFields())) {
		const probe = amountProbeValue(field.type, input[name], name);
		if (probe.changed) {
			result[name] = probe.value;
			changed = true;
		}
	}
	return { changed, value: result };
}
