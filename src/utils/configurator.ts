import fs from "node:fs";
import path from "node:path";

import {
	checkbox,
	confirm,
	input,
	password as inputPassword,
	select,
} from "@inquirer/prompts";

import { FileReporter } from "./file-reporter";
import { safeStringify } from "./safe-stringify";
import { z } from "zod";

export enum TestSuites {
	statuses = "statuses",
	large_payloads = "large_payloads",
	xlarge_payloads = "xlarge_payloads",
	performance = "performance",
	side_injection = "side_injection",
	advanced_strings = "advanced_strings",
	malformed_requests = "malformed_requests",
	rest_injection_errors = "rest_injection_errors",
	rest_file_path = "rest_file_path",
	rest_authorization = "rest_authorization",
	rest_roles_scopes = "rest_roles_scopes",
	rest_jwt_unsigned = "rest_jwt_unsigned",
	rest_security_posture = "rest_security_posture",
	rest_platform_fingerprints = "rest_platform_fingerprints",
	tls_checks = "tls_checks",
	graphql_resource_exhaustion = "graphql_resource_exhaustion",
	graphql_batching = "graphql_batching",
	graphql_schema_discovery = "graphql_schema_discovery",
	graphql_authorization = "graphql_authorization",
	graphql_mutation_safety = "graphql_mutation_safety",
	graphql_injection_errors = "graphql_injection_errors",
	rest_rate_limits = "rest_rate_limits",
}

const configurationSchema = z
	.object({
		protocol: z.enum(["rest", "graphql", "soap", "postman"]).optional(),
		swagger: z.string().optional(),
		wsdl: z.string().optional(),
		soapOperations: z.array(z.string().min(1)).max(20).optional(),
		postmanCollection: z.string().optional(),
		postmanEnvironment: z.string().optional(),
		schema: z.string().optional(),
		introspectSchema: z.boolean().optional(),
		graphqlAuthorizationProbes: z
			.array(
				z.object({
					name: z.string().min(1),
					query: z.string().min(1),
					variables: z.record(z.string(), z.unknown()).optional(),
					identity: z.enum(["anonymous", "configured"]),
					expected: z.enum(["allow", "reject"]),
				}),
			)
			.optional(),
		graphqlMutationsEnabled: z.boolean().optional(),
		graphqlMutationProbes: z
			.array(
				z.object({
					name: z.string().min(1),
					query: z.string().min(1),
					variables: z.record(z.string(), z.unknown()).optional(),
					verifyQuery: z.string().min(1),
					verifyVariables: z.record(z.string(), z.unknown()).optional(),
					identity: z.enum(["anonymous", "configured"]),
					expected: z.enum(["allow", "reject"]),
				}),
			)
			.optional(),
		restAuthorizationUsers: z
			.array(
				z.object({
					name: z.string().min(1),
					user: z.string().min(1),
					password: z.string().min(1),
				}),
			)
			.length(2)
			.optional(),
		restRoleScopeIdentities: z
			.array(
				z.object({
					name: z.string().min(1),
					roles: z.array(z.string().min(1)).default([]),
					scopes: z.array(z.string().min(1)).default([]),
					user: z.string().optional(),
					password: z.string().optional(),
				}),
			)
			.min(2)
			.max(8)
			.optional(),
		restAuthorizationProbes: z
			.array(
				z.object({
					name: z.string().min(1),
					path: z
						.string()
						.startsWith("/")
						.refine(
							(path) =>
								!path.startsWith("//") &&
								!path.includes("#") &&
								!path.includes("?"),
						),
					method: z.enum([
						"GET",
						"HEAD",
						"OPTIONS",
						"POST",
						"PUT",
						"PATCH",
						"DELETE",
					]),
					pathParameters: z.record(z.string(), z.string()).optional(),
					query: z
						.record(z.string(), z.union([z.string(), z.number(), z.boolean()]))
						.optional(),
					body: z.unknown().optional(),
					expectedUserA: z.enum(["allow", "reject"]),
					expectedUserB: z.enum(["allow", "reject"]),
				}),
			)
			.optional(),
		restRateLimitRequests: z.number().int().min(2).max(20).optional(),
		restRateLimitExpect429: z.boolean().optional(),
		restRateLimitMutationsEnabled: z.boolean().optional(),
		restAuthorizationMutationsEnabled: z.boolean().optional(),
		api: z
			.string()
			.url()
			.refine(
				(value) => ["http:", "https:"].includes(new URL(value).protocol),
				"must use HTTP or HTTPS",
			),
		user: z.string(),
		password: z.string(),
		hasAuth: z.boolean(),
		loginEndpoint: z.string(),
		loginPayload: z.string(),
		skip: z.array(z.string()),
		match: z.array(z.string()),
		suites: z.array(z.nativeEnum(TestSuites)),
	})
	.superRefine((configuration, context) => {
		if (
			configuration.suites.includes(TestSuites.rest_rate_limits) &&
			configuration.protocol !== "rest"
		) {
			context.addIssue({
				code: "custom",
				path: ["suites"],
				message: "REST rate-limit checks require protocol=rest",
			});
		}
		if (configuration.protocol === "soap") {
			if (!configuration.wsdl) {
				context.addIssue({
					code: "custom",
					path: ["wsdl"],
					message: "SOAP protocol requires a WSDL 1.1 definition path or URL",
				});
			}
			if (!configuration.soapOperations?.length) {
				context.addIssue({
					code: "custom",
					path: ["soapOperations"],
					message:
						"Select SOAP operations explicitly; each selected operation may execute a state-changing request",
				});
			}
			if (
				new Set(configuration.soapOperations ?? []).size !==
				(configuration.soapOperations ?? []).length
			) {
				context.addIssue({
					code: "custom",
					path: ["soapOperations"],
					message: "SOAP operation selections must be unique",
				});
			}
		}
		if (
			configuration.protocol === "postman" &&
			!configuration.postmanCollection
		) {
			context.addIssue({
				code: "custom",
				path: ["postmanCollection"],
				message: "Postman protocol requires a collection v2.1 JSON path",
			});
		}
		if (
			configuration.protocol === "graphql" &&
			!configuration.schema &&
			!configuration.introspectSchema
		) {
			context.addIssue({
				code: "custom",
				path: ["schema"],
				message:
					"Set a local GraphQL SDL schema path or enable endpoint introspection",
			});
		}
		if (
			configuration.suites.some((suite) => suite.startsWith("graphql_")) &&
			configuration.protocol !== "graphql"
		) {
			context.addIssue({
				code: "custom",
				path: ["suites"],
				message: "GraphQL-specific test suites require protocol=graphql",
			});
		}
		if (
			configuration.suites.includes(TestSuites.rest_injection_errors) &&
			configuration.protocol === "graphql"
		) {
			context.addIssue({
				code: "custom",
				path: ["suites"],
				message: "REST injection probes require protocol=rest",
			});
		}
		if (
			configuration.suites.includes(TestSuites.rest_file_path) &&
			configuration.protocol === "graphql"
		) {
			context.addIssue({
				code: "custom",
				path: ["suites"],
				message: "REST file-path probes require protocol=rest",
			});
		}
		if (
			configuration.suites.includes(TestSuites.rest_jwt_unsigned) &&
			configuration.protocol === "graphql"
		) {
			context.addIssue({
				code: "custom",
				path: ["suites"],
				message: "JWT bearer probes require protocol=rest",
			});
		}
		if (
			configuration.suites.includes(TestSuites.rest_jwt_unsigned) &&
			!configuration.hasAuth
		) {
			context.addIssue({
				code: "custom",
				path: ["hasAuth"],
				message: "JWT bearer probes require configured authentication",
			});
		}
		if (
			configuration.suites.includes(TestSuites.rest_security_posture) &&
			configuration.protocol === "graphql"
		) {
			context.addIssue({
				code: "custom",
				path: ["suites"],
				message: "REST security posture checks require protocol=rest",
			});
		}
		if (
			configuration.suites.includes(TestSuites.rest_platform_fingerprints) &&
			configuration.protocol === "graphql"
		) {
			context.addIssue({
				code: "custom",
				path: ["suites"],
				message: "REST platform fingerprints require protocol=rest",
			});
		}
		if (
			configuration.suites.includes(TestSuites.rest_authorization) &&
			configuration.protocol === "graphql"
		) {
			context.addIssue({
				code: "custom",
				path: ["suites"],
				message: "REST authorization probes require protocol=rest",
			});
		}
		if (
			configuration.suites.includes(TestSuites.rest_roles_scopes) &&
			configuration.protocol !== "rest"
		) {
			context.addIssue({
				code: "custom",
				path: ["suites"],
				message: "OpenAPI roles/scopes checks require protocol=rest",
			});
		}
		if (
			configuration.suites.includes(TestSuites.rest_roles_scopes) &&
			(!configuration.restRoleScopeIdentities?.length ||
				!configuration.hasAuth ||
				!configuration.loginEndpoint ||
				!configuration.loginPayload)
		) {
			context.addIssue({
				code: "custom",
				path: ["restRoleScopeIdentities"],
				message:
					"OpenAPI roles/scopes checks require at least two identities, configured login, and per-identity roles/scopes",
			});
		}
		if (
			configuration.suites.includes(TestSuites.rest_authorization) &&
			!configuration.restAuthorizationProbes?.length
		) {
			context.addIssue({
				code: "custom",
				path: ["restAuthorizationProbes"],
				message:
					"REST authorization probes require caller-defined request and identity expectations",
			});
		}
		if (
			configuration.suites.includes(TestSuites.rest_authorization) &&
			(!configuration.loginEndpoint || !configuration.loginPayload)
		) {
			context.addIssue({
				code: "custom",
				path: ["loginEndpoint"],
				message:
					"REST authorization identities require the configured login endpoint and payload template",
			});
		}
		if (
			configuration.restAuthorizationProbes?.some(
				(probe) => !["GET", "HEAD", "OPTIONS"].includes(probe.method),
			) &&
			!configuration.restAuthorizationMutationsEnabled
		) {
			context.addIssue({
				code: "custom",
				path: ["restAuthorizationMutationsEnabled"],
				message:
					"Non-read-only REST authorization probes require explicit opt-in",
			});
		}
		if (
			configuration.suites.includes(TestSuites.graphql_mutation_safety) &&
			(!configuration.graphqlMutationsEnabled ||
				!configuration.graphqlMutationProbes?.length)
		) {
			context.addIssue({
				code: "custom",
				path: ["graphqlMutationProbes"],
				message:
					"GraphQL mutation checks require explicit opt-in and mutation/state-verification probes",
			});
		}
		if (
			configuration.suites.includes(TestSuites.graphql_mutation_safety) &&
			configuration.graphqlMutationProbes?.some(
				(probe) => probe.identity === "configured",
			) &&
			!configuration.hasAuth
		) {
			context.addIssue({
				code: "custom",
				path: ["hasAuth"],
				message:
					"Configured-identity GraphQL mutation probes require hasAuth=true",
			});
		}
		if (
			configuration.suites.includes(TestSuites.graphql_authorization) &&
			(!configuration.graphqlAuthorizationProbes?.length ||
				!configuration.hasAuth)
		) {
			context.addIssue({
				code: "custom",
				path: ["graphqlAuthorizationProbes"],
				message:
					"GraphQL authorization checks require configured authentication and explicit probe expectations",
			});
		}
		if (
			configuration.introspectSchema &&
			configuration.protocol !== "graphql"
		) {
			context.addIssue({
				code: "custom",
				path: ["introspectSchema"],
				message: "Endpoint schema introspection is only available for GraphQL",
			});
		}
		if (
			(!configuration.protocol || configuration.protocol === "rest") &&
			!configuration.swagger
		) {
			context.addIssue({
				code: "custom",
				path: ["swagger"],
				message: "An OpenAPI/Swagger path is required for REST",
			});
		}
	});

export function parseConfiguration(value: unknown): TrashPandaConfiguration {
	return configurationSchema.parse(value);
}

export function configurationForSaving(
	configuration: TrashPandaConfiguration,
): TrashPandaConfiguration {
	const {
		restAuthorizationUsers: _restAuthorizationUsers,
		restRoleScopeIdentities,
		...safe
	} = configuration;
	return {
		...safe,
		restRoleScopeIdentities: restRoleScopeIdentities?.map(
			({ name, roles, scopes }) => ({ name, roles, scopes }),
		),
		password: "",
	};
}

export interface TrashPandaConfiguration {
	protocol?: "rest" | "graphql" | "soap" | "postman";
	swagger?: string;
	wsdl?: string;
	soapOperations?: string[];
	postmanCollection?: string;
	postmanEnvironment?: string;
	schema?: string;
	introspectSchema?: boolean;
	graphqlAuthorizationProbes?: Array<{
		name: string;
		query: string;
		variables?: Record<string, unknown>;
		identity: "anonymous" | "configured";
		expected: "allow" | "reject";
	}>;
	graphqlMutationsEnabled?: boolean;
	graphqlMutationProbes?: Array<{
		name: string;
		query: string;
		variables?: Record<string, unknown>;
		verifyQuery: string;
		verifyVariables?: Record<string, unknown>;
		identity: "anonymous" | "configured";
		expected: "allow" | "reject";
	}>;
	restAuthorizationUsers?: Array<{
		name: string;
		user: string;
		password: string;
	}>;
	restRoleScopeIdentities?: Array<{
		name: string;
		roles: string[];
		scopes: string[];
		user?: string;
		password?: string;
	}>;
	restAuthorizationProbes?: Array<{
		name: string;
		path: string;
		method: "GET" | "HEAD" | "OPTIONS" | "POST" | "PUT" | "PATCH" | "DELETE";
		pathParameters?: Record<string, string>;
		query?: Record<string, string | number | boolean>;
		body?: unknown;
		expectedUserA: "allow" | "reject";
		expectedUserB: "allow" | "reject";
	}>;
	restAuthorizationMutationsEnabled?: boolean;
	restRateLimitRequests?: number;
	restRateLimitExpect429?: boolean;
	restRateLimitMutationsEnabled?: boolean;
	api: string;
	user: string;
	password: string;
	hasAuth: boolean;
	loginEndpoint: string;
	loginPayload: string;
	skip: string[];
	match: string[];
	suites: TestSuites[];
}

export async function promptRestAuthorizationUsers(
	configuration: TrashPandaConfiguration,
): Promise<TrashPandaConfiguration> {
	if (!configuration.suites.includes(TestSuites.rest_authorization)) {
		return configuration;
	}
	const users: NonNullable<TrashPandaConfiguration["restAuthorizationUsers"]> =
		[];
	for (const identity of ["A", "B"]) {
		const name = await input({
			message: `Name for authorization user ${identity}:`,
		});
		const user = await input({
			message: `Username for authorization user ${identity}:`,
		});
		const password = await inputPassword({
			message: `Password for authorization user ${identity}:`,
		});
		if (!name.trim() || !user.trim() || !password) {
			throw new Error(
				"Both authorization identities require a name and credentials",
			);
		}
		users.push({ name, user, password });
	}
	return { ...configuration, restAuthorizationUsers: users };
}
export async function promptRestRoleScopeCredentials(
	configuration: TrashPandaConfiguration,
): Promise<TrashPandaConfiguration> {
	if (!configuration.suites.includes(TestSuites.rest_roles_scopes)) {
		return configuration;
	}
	const identities = configuration.restRoleScopeIdentities ?? [];
	if (identities.length < 2) {
		throw new Error(
			"Roles/scopes checks require at least two configured identities",
		);
	}
	const configured = [];
	for (const identity of identities) {
		const user = await input({
			message: `Username for role/scope identity ${identity.name}:`,
			default: blankToUndefined(identity.user ?? ""),
		});
		const password = await inputPassword({
			message: `Password for role/scope identity ${identity.name}:`,
		});
		if (!user.trim() || !password) {
			throw new Error(`Identity ${identity.name} requires login credentials`);
		}
		configured.push({ ...identity, user, password });
	}
	return { ...configuration, restRoleScopeIdentities: configured };
}

export async function interactiveConfiguration(): Promise<{
	config: TrashPandaConfiguration;
	projectName: string;
}> {
	let defaults: TrashPandaConfiguration = {
		protocol: "rest",
		swagger: "",
		wsdl: "",
		soapOperations: [],
		postmanCollection: "",
		postmanEnvironment: "",
		schema: "",
		api: "",
		user: "",
		password: "",
		hasAuth: true,
		loginEndpoint: "",
		loginPayload: "",
		skip: [],
		match: [],
		suites: [],
	};

	let projectName: string = "";
	while (projectName.length === 0) {
		projectName = (
			await input({
				message: "Project name",
			})
		)
			.replaceAll(" ", "")
			.trim();
	}

	if (!/^[\w-]+$/.test(projectName)) {
		throw new Error(
			"Project name may contain only letters, numbers, underscores, and hyphens",
		);
	}

	const configFile = path.join(".", `trashpanda-${projectName}.json`);

	if (fs.existsSync(configFile)) {
		const load = await confirm({
			message: "Load existing configuration ?",
			default: true,
		});

		if (load) {
			defaults = parseConfiguration(
				JSON.parse(fs.readFileSync(configFile, "utf-8")),
			);
			defaults.suites = defaults.suites || [];
			defaults.skip = defaults.skip || [];
		}
	}

	const protocol = await select({
		message: "API protocol",
		choices: [
			{ name: "REST (OpenAPI/Swagger)", value: "rest" },
			{ name: "GraphQL", value: "graphql" },
			{ name: "SOAP (WSDL 1.1)", value: "soap" },
			{ name: "Postman Collection v2.1", value: "postman" },
		],
		default: defaults.protocol ?? "rest",
	});
	const swagger =
		protocol === "rest"
			? await input({
					message: "URL or path to the OpenAPI/Swagger definition:",
					default: blankToUndefined(defaults.swagger ?? ""),
				})
			: "";
	const wsdl =
		protocol === "soap"
			? await input({
					message: "URL or path to the WSDL 1.1 definition:",
					default: blankToUndefined(defaults.wsdl ?? ""),
				})
			: "";
	const soapOperations =
		protocol === "soap"
			? (
					await input({
						message:
							"Explicit SOAP operation selectors (comma-separated service.port.operation):",
						default: defaults.soapOperations?.join(", ") ?? "",
					})
				)
					.split(",")
					.map((operation) => operation.trim())
					.filter(Boolean)
			: [];
	const postmanCollection =
		protocol === "postman"
			? await input({
					message: "Path to Postman Collection v2.1 JSON:",
					default: blankToUndefined(defaults.postmanCollection ?? ""),
				})
			: "";
	const postmanEnvironment =
		protocol === "postman"
			? await input({
					message:
						"Optional Postman environment JSON path (contains secrets; kept out of config):",
					default: blankToUndefined(defaults.postmanEnvironment ?? ""),
				})
			: "";
	const introspectSchema =
		protocol === "graphql"
			? await confirm({
					message: "Import schema from endpoint introspection?",
					default: defaults.introspectSchema ?? false,
				})
			: false;
	const schema =
		protocol === "graphql" && !introspectSchema
			? await input({
					message: "Path to the GraphQL SDL schema file:",
					default: blankToUndefined(defaults.schema ?? ""),
				})
			: "";
	const api = await input({
		message: "URL to the running API endpoint:",
		default: blankToUndefined(defaults.api),
	});

	const hasAuth =
		protocol === "postman"
			? false
			: await confirm({
					message: "Has auth ?",
					default: defaults.hasAuth,
				});

	let loginEndpoint = defaults.loginEndpoint;
	let loginPayload = defaults.loginPayload;
	let user = defaults.user;
	let password = defaults.password;
	if (hasAuth) {
		user = await input({
			message: "User name:",
			default: blankToUndefined(defaults.user),
		});
		password = await inputPassword({
			message: "Password: (blank for reuse)",
		});

		loginEndpoint = await input({
			message: "Login endpoint:",
			default: blankToUndefined(defaults.loginEndpoint),
		});
		loginPayload = await input({
			message: "Login payload:",
			default: blankToUndefined(defaults.loginPayload),
		});
	}

	const skip = await input({
		message: "APIs to skip (; as delimiter):",
		default: blankToUndefined((defaults.skip ?? []).join(";")),
	});

	const match = await input({
		message: "APIs to match (; as delimiter):",
		default: blankToUndefined((defaults.match ?? []).join(";")),
	});

	const suites = await checkbox({
		message: "Select tests suites",
		choices: [
			{
				name: "API statuses",
				value: TestSuites.statuses,
				checked: defaults.suites.includes(TestSuites.statuses),
			},
			{
				name: "Performance",
				value: TestSuites.performance,
				checked: defaults.suites.includes(TestSuites.performance),
			},
			{
				name: "REST API rate-limit checks (bounded request burst)",
				value: TestSuites.rest_rate_limits,
				checked: defaults.suites.includes(TestSuites.rest_rate_limits),
			},
			{
				name: "REST injection and backend-error observations",
				value: TestSuites.rest_injection_errors,
				checked: defaults.suites.includes(TestSuites.rest_injection_errors),
			},
			{
				name: "REST authorization comparisons (two users)",
				value: TestSuites.rest_authorization,
				checked: defaults.suites.includes(TestSuites.rest_authorization),
			},
			{
				name: "OpenAPI x-roles and OAuth2 scope authorization",
				value: TestSuites.rest_roles_scopes,
				checked: defaults.suites.includes(TestSuites.rest_roles_scopes),
			},
			{
				name: "REST file-path traversal checks (read-only operations)",
				value: TestSuites.rest_file_path,
				checked: defaults.suites.includes(TestSuites.rest_file_path),
			},
			{
				name: "REST unsigned-JWT bearer checks (read-only operations)",
				value: TestSuites.rest_jwt_unsigned,
				checked: defaults.suites.includes(TestSuites.rest_jwt_unsigned),
			},
			{
				name: "REST CORS, security-header, and cache observations (read-only)",
				value: TestSuites.rest_security_posture,
				checked: defaults.suites.includes(TestSuites.rest_security_posture),
			},
			{
				name: "REST framework/cloud response fingerprints (informational)",
				value: TestSuites.rest_platform_fingerprints,
				checked: defaults.suites.includes(
					TestSuites.rest_platform_fingerprints,
				),
			},
			{
				name: "TLS certificate, protocol, and cipher posture",
				value: TestSuites.tls_checks,
				checked: defaults.suites.includes(TestSuites.tls_checks),
			},
			{
				name: "Side Injection",
				value: TestSuites.side_injection,
				checked: defaults.suites.includes(TestSuites.side_injection),
			},
			{
				name: "Advanced String Tests",
				value: TestSuites.advanced_strings,
				checked: defaults.suites.includes(TestSuites.advanced_strings),
			},
			{
				name: "Large payloads",
				value: TestSuites.large_payloads,
				checked: defaults.suites.includes(TestSuites.large_payloads),
			},
			{
				name: "XLarge payloads",
				value: TestSuites.xlarge_payloads,
				checked: defaults.suites.includes(TestSuites.xlarge_payloads),
			},
			{
				name: "Malformed Requests",
				value: TestSuites.malformed_requests,
				checked: defaults.suites.includes(TestSuites.malformed_requests),
			},
			{
				name: "GraphQL resource-exhaustion limits",
				value: TestSuites.graphql_resource_exhaustion,
				checked: defaults.suites.includes(
					TestSuites.graphql_resource_exhaustion,
				),
			},
			{
				name: "GraphQL batching and alias limits",
				value: TestSuites.graphql_batching,
				checked: defaults.suites.includes(TestSuites.graphql_batching),
			},
			{
				name: "GraphQL schema-discovery visibility",
				value: TestSuites.graphql_schema_discovery,
				checked: defaults.suites.includes(TestSuites.graphql_schema_discovery),
			},
			{
				name: "GraphQL object and field authorization",
				value: TestSuites.graphql_authorization,
				checked: defaults.suites.includes(TestSuites.graphql_authorization),
			},
			{
				name: "GraphQL mutation safety (state changing)",
				value: TestSuites.graphql_mutation_safety,
				checked: defaults.suites.includes(TestSuites.graphql_mutation_safety),
			},
			{
				name: "GraphQL backend injection and error disclosure",
				value: TestSuites.graphql_injection_errors,
				checked: defaults.suites.includes(TestSuites.graphql_injection_errors),
			},
		],
	});
	let restRateLimitRequests = defaults.restRateLimitRequests ?? 5;
	let restRateLimitExpect429 = defaults.restRateLimitExpect429 ?? false;
	let restRateLimitMutationsEnabled =
		defaults.restRateLimitMutationsEnabled ?? false;
	if (protocol === "rest" && suites.includes(TestSuites.rest_rate_limits)) {
		restRateLimitRequests = Number(
			await input({
				message: "Rate-limit request budget per operation (2–20):",
				default: String(restRateLimitRequests),
			}),
		);
		restRateLimitExpect429 = await confirm({
			message: "Require an HTTP 429 response within this request budget?",
			default: restRateLimitExpect429,
		});
		restRateLimitMutationsEnabled = await confirm({
			message:
				"Include state-changing operations? Repeated requests may mutate target state.",
			default: restRateLimitMutationsEnabled,
		});
	}
	let restAuthorizationProbes = defaults.restAuthorizationProbes ?? [];
	let restAuthorizationMutationsEnabled =
		defaults.restAuthorizationMutationsEnabled ?? false;
	if (protocol === "rest" && suites.includes(TestSuites.rest_authorization)) {
		const probes = await input({
			message:
				"REST authorization probes (JSON array; see the configuration reference):",
			default: safeStringify(restAuthorizationProbes),
		});
		restAuthorizationProbes = JSON.parse(probes);
		if (
			restAuthorizationProbes.some(
				(probe) => !["GET", "HEAD", "OPTIONS"].includes(probe.method),
			)
		) {
			restAuthorizationMutationsEnabled = await confirm({
				message:
					"Allow non-read-only REST authorization probes? They can change target state.",
				default: restAuthorizationMutationsEnabled,
			});
		}
	}
	let restRoleScopeIdentities = defaults.restRoleScopeIdentities ?? [];
	if (protocol === "rest" && suites.includes(TestSuites.rest_roles_scopes)) {
		const identities = await input({
			message:
				"Role/scope identities (JSON array of {name, roles, scopes}; credentials are prompted separately):",
			default: safeStringify(
				restRoleScopeIdentities.map(({ name, roles, scopes }) => ({
					name,
					roles,
					scopes,
				})),
			),
		});
		restRoleScopeIdentities = JSON.parse(identities);
	}

	let graphqlMutationsEnabled = defaults.graphqlMutationsEnabled ?? false;
	let graphqlMutationProbes = defaults.graphqlMutationProbes ?? [];
	if (
		protocol === "graphql" &&
		suites.includes(TestSuites.graphql_mutation_safety)
	) {
		graphqlMutationsEnabled = await confirm({
			message:
				"Allow state-changing GraphQL probes? Use only an isolated disposable test environment.",
			default: graphqlMutationsEnabled,
		});
		const probes = await input({
			message:
				"GraphQL mutation probes (JSON array; see the configuration reference):",
			default: safeStringify(graphqlMutationProbes),
		});
		graphqlMutationProbes = JSON.parse(probes);
	}

	let graphqlAuthorizationProbes = defaults.graphqlAuthorizationProbes ?? [];
	if (
		protocol === "graphql" &&
		suites.includes(TestSuites.graphql_authorization)
	) {
		const probes = await input({
			message:
				"GraphQL authorization probes (JSON array; see the configuration reference):",
			default: safeStringify(graphqlAuthorizationProbes),
		});
		graphqlAuthorizationProbes = JSON.parse(probes);
	}

	let response: TrashPandaConfiguration = {
		protocol,
		swagger,
		wsdl,
		soapOperations,
		postmanCollection,
		postmanEnvironment,
		schema,
		graphqlAuthorizationProbes,
		graphqlMutationsEnabled,
		graphqlMutationProbes,
		restAuthorizationProbes,
		restAuthorizationMutationsEnabled,
		restRateLimitRequests,
		restRateLimitExpect429,
		restRateLimitMutationsEnabled,
		restRoleScopeIdentities,
		api,
		user,
		password: blankToUndefined(password) ?? defaults.password,
		hasAuth,
		loginEndpoint,
		loginPayload,
		skip: skip.split(";"),
		match: match.split(";"),
		suites: suites,
	};
	response = await promptRestAuthorizationUsers(response);
	response = await promptRestRoleScopeCredentials(response);
	const save = await confirm({
		message: "Save configuration ?",
		default: false,
	});

	if (save) {
		fs.writeFileSync(
			configFile,
			safeStringify(configurationForSaving(response), null, 4),
		);
	}

	FileReporter.restReporter = new FileReporter(`${projectName}-rest`);
	FileReporter.errorReporter = new FileReporter(`${projectName}-errors`);

	return {
		projectName,
		config: parseConfiguration(response),
	};
}

function blankToUndefined(value: string): string | undefined {
	if (value === "") {
		return undefined;
	}
	return value;
}
