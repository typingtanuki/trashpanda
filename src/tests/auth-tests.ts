import { checkAuthenticated } from "./check-authenticated";
import { checkValidation } from "./check-validation";
import { computeMaxVariations } from "../generators/possible-values";
import { resolveApiParameters } from "../utils/api";
import type { Test, TestGeneratorParameters } from "../utils/types";
import {
	TestSuites,
	type TrashPandaConfiguration,
} from "../utils/configurator";

function unsignedJwtProbe(): string {
	const header = Buffer.from(
		JSON.stringify({ alg: "none", typ: "JWT" }),
	).toString("base64url");
	const payload = Buffer.from(
		JSON.stringify({ sub: "trashpanda-probe", exp: 4_102_444_800 }),
	).toString("base64url");
	return `Bearer ${header}.${payload}.`;
}

export function addAuthTests(
	index: number,
	out: Test[],
	parameters: TestGeneratorParameters,
	configuration: TrashPandaConfiguration,
): number {
	const api = parameters.api;
	const validBodies = parameters.validBodies;
	const validQueryParameterVariations =
		parameters.validQueryParameterVariations;
	const validPathParameterVariations = parameters.validPathParameterVariations;

	const maxVariations = Math.max(
		computeMaxVariations(
			validQueryParameterVariations,
			validPathParameterVariations,
		),
		1,
	);

	let i = index;

	for (const body of validBodies) {
		for (let j = 0; j < maxVariations; j++) {
			i++;
			const successApi = resolveApiParameters(
				api,
				validQueryParameterVariations,
				validPathParameterVariations,
				j,
			);

			if (successApi === null) {
				continue;
			}

			const succeedWhenNoAuth = successApi.securityHeaders.length === 0;

			out.push({
				api: successApi,
				name: `${i} No token`,
				expectSuccess: api.securityHeaders.length === 0,
				executor: (_token: string) => {
					return checkAuthenticated(
						successApi,
						null,
						succeedWhenNoAuth,
						body,
						configuration,
					);
				},
				errors: [],
			});
			out.push({
				api: successApi,
				name: `${i} Invalid token`,
				expectSuccess: api.securityHeaders.length === 0,
				executor: (_token: string) => {
					return checkAuthenticated(
						successApi,
						"Not a token",
						succeedWhenNoAuth,
						body,
						configuration,
					);
				},
				errors: [],
			});
			out.push({
				api: successApi,
				name: `${i} Truncated Token`,
				expectSuccess: api.securityHeaders.length === 0,
				executor: (token: string) => {
					return checkAuthenticated(
						successApi,
						token.slice(0, -1),
						succeedWhenNoAuth,
						body,
						configuration,
					);
				},
				errors: [],
			});
			out.push({
				api: successApi,
				name: `${i} Expanded Token`,
				expectSuccess: api.securityHeaders.length === 0,
				executor: (token: string) => {
					return checkAuthenticated(
						successApi,
						`${token}zz`,
						succeedWhenNoAuth,
						body,
						configuration,
					);
				},
				errors: [],
			});
			out.push({
				api: successApi,
				name: `${i} Valid token, any data`,
				expectSuccess: true,
				executor: (token: string) => {
					return checkAuthenticated(
						successApi,
						token,
						true,
						body,
						configuration,
					);
				},
				errors: [],
			});
			out.push({
				api: successApi,
				name: `${i} Valid token, valid data`,
				expectSuccess: true,
				executor: (token: string) => {
					return checkValidation(successApi, token, true, body, configuration);
				},
				errors: [],
			});
			if (
				configuration.suites.includes(TestSuites.rest_jwt_unsigned) &&
				api.securityHeaders.length > 0 &&
				["GET", "HEAD", "OPTIONS"].includes(api.method.toUpperCase())
			) {
				i++;
				out.push({
					api: successApi,
					name: `${i} Unsigned JWT (alg=none)`,
					expectSuccess: false,
					executor: () =>
						checkAuthenticated(
							successApi,
							unsignedJwtProbe(),
							false,
							body,
							configuration,
						),
					errors: [],
				});
			}
		}
	}
	return i;
}
