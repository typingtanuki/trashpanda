import { Series } from "../generators/series";
import type { PossibleValues } from "../generators/possible-values";
import { getToken } from "../utils/rest-token";
import { rest } from "../utils/rest";
import { resolveApiParameters, type Api } from "../utils/api";
import {
	TestSuites,
	type TrashPandaConfiguration,
} from "../utils/configurator";
import type { ApiResponseDetails, Test } from "../utils/types";

export function addRestRoleScopeTests(
	index: number,
	out: Test[],
	api: Api,
	configuration: TrashPandaConfiguration,
	queryParameters: PossibleValues<unknown>[],
	pathParameters: PossibleValues<unknown>[],
): number {
	if (!configuration.suites.includes(TestSuites.rest_roles_scopes))
		return index;
	if (!["GET", "HEAD", "OPTIONS"].includes(api.method.toUpperCase()))
		return index;

	const requiredRoles = api.requiredRoles ?? [];
	const scopeAlternatives = api.oauthScopeAlternatives ?? [];
	if (
		requiredRoles.length === 0 &&
		!scopeAlternatives.some((alternative) => alternative.length > 0)
	) {
		return index;
	}

	const identities = configuration.restRoleScopeIdentities ?? [];
	if (identities.length < 2) {
		throw new Error("REST role/scope checks require at least two identities");
	}
	const requestApi = resolveApiParameters(
		api,
		queryParameters,
		pathParameters,
		0,
	);
	if (!requestApi) return index;

	const body = {
		value: null,
		pathOfInterest: ".",
		reasonOfInterest: "role/scope access",
		series: Series.Valid,
	};
	index++;
	out.push({
		api: requestApi,
		name: `REST role/scope access: ${api.method.toUpperCase()} ${api.path}`,
		expectSuccess: true,
		executor: async (): Promise<ApiResponseDetails> => {
			const responses = await Promise.all(
				identities.map(async (identity) => {
					if (!identity.user || !identity.password) {
						throw new Error(
							`Identity ${identity.name} requires login credentials`,
						);
					}
					const token = await getToken({
						...configuration,
						user: identity.user,
						password: identity.password,
					});
					const roleMatch = requiredRoles.every((role) =>
						identity.roles.includes(role),
					);
					const scopeMatch =
						scopeAlternatives.length === 0 ||
						scopeAlternatives.some((alternative) =>
							alternative.every((scope) => identity.scopes.includes(scope)),
						);
					const expected = roleMatch && scopeMatch ? "allow" : "deny";
					return {
						identity,
						expected,
						response: await rest(configuration.api, token, requestApi, body),
					};
				}),
			);
			const mismatches = responses.filter(
				({ expected, response }) =>
					response.status === -1 ||
					response.status >= 500 ||
					(expected === "allow"
						? response.status < 200 || response.status >= 300
						: ![401, 403, 404].includes(response.status)),
			);
			const last = responses[responses.length - 1].response;
			return {
				...last,
				body,
				url: configuration.api + requestApi.path,
				cause: mismatches.length
					? `REST role/scope access mismatch for ${mismatches.map(({ identity }) => identity.name).join(", ")}`
					: null,
				observation: responses
					.map(
						({ identity, expected, response }) =>
							`${identity.name}: expected ${expected}, HTTP ${response.status}`,
					)
					.join("; "),
			};
		},
		errors: [],
	});
	return index;
}
