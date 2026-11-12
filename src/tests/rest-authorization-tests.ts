import { getToken } from "../utils/rest-token";
import { rest } from "../utils/rest";
import {
	TestSuites,
	type TrashPandaConfiguration,
} from "../utils/configurator";
import type { Api } from "../utils/api";
import { Series } from "../generators/series";
import type { Test, ApiResponseDetails } from "../utils/types";

export function addRestAuthorizationTests(
	index: number,
	out: Test[],
	api: Api,
	configuration: TrashPandaConfiguration,
): number {
	if (!configuration.suites.includes(TestSuites.rest_authorization)) {
		return index;
	}
	const users = configuration.restAuthorizationUsers;
	if (users?.length !== 2) {
		throw new Error(
			"REST authorization probes require two interactive identities",
		);
	}

	for (const probe of configuration.restAuthorizationProbes ?? []) {
		if (probe.path !== api.path || probe.method !== api.method.toUpperCase()) {
			continue;
		}
		index++;
		const requestPath = Object.entries(probe.pathParameters ?? {}).reduce(
			(path, [name, value]) =>
				path.replaceAll(`{${name}}`, encodeURIComponent(value)),
			probe.path,
		);
		if (/\{[^{}]+\}/.test(requestPath)) {
			throw new Error(
				`REST authorization probe ${probe.name} has unresolved path parameters`,
			);
		}
		const query = new URLSearchParams(
			Object.entries(probe.query ?? {}).map(([name, value]) => [
				name,
				String(value),
			]),
		).toString();
		const requestApi: Api = {
			...api,
			path: `${requestPath}${query ? `?${query}` : ""}`,
			method: probe.method as Api["method"],
		};
		const body = {
			value: probe.body,
			pathOfInterest: ".",
			reasonOfInterest: probe.name,
			series: Series.Valid,
		};
		const test: Test = {
			api: requestApi,
			name: `REST authorization comparison: ${probe.name}`,
			expectSuccess: true,
			executor: async (): Promise<ApiResponseDetails> => {
				const responses = await Promise.all(
					users.map(async (user, userIndex) => {
						const token = await getToken({
							...configuration,
							user: user.user,
							password: user.password,
						});
						const response = await rest(
							configuration.api,
							token,
							requestApi,
							body,
						);
						return {
							user,
							response,
							expected:
								userIndex === 0 ? probe.expectedUserA : probe.expectedUserB,
							allowed: response.status >= 200 && response.status < 300,
							denied: [401, 403, 404].includes(response.status),
						};
					}),
				);
				const mismatches = responses.filter(({ expected, allowed, denied }) =>
					expected === "allow" ? !allowed : !denied,
				);
				const last = responses[1].response;
				const cause = mismatches.length
					? `REST authorization probe ${probe.name} did not match expected access for ${mismatches.map(({ user }) => user.name).join(", ")}`
					: null;
				return {
					...last,
					cause,
					body,
					url: configuration.api + requestApi.path,
					observation: responses
						.map(
							({ user, response }) => `${user.name}: HTTP ${response.status}`,
						)
						.join("; "),
				};
			},
			errors: [],
		};
		out.push(test);
	}
	return index;
}
