import { Series } from "../generators/series";
import type {
	PossibleValues,
	TrackingValue,
} from "../generators/possible-values";
import { resolveApiParameters, type Api } from "../utils/api";
import { rest, type RestResponse } from "../utils/rest";
import {
	TestSuites,
	type TrashPandaConfiguration,
} from "../utils/configurator";
import type { ApiResponseDetails, Test } from "../utils/types";

const SAFE_METHODS: Record<string, true> = {
	GET: true,
	HEAD: true,
	OPTIONS: true,
};
const RATE_LIMIT_HEADERS = [
	"ratelimit-limit",
	"ratelimit-remaining",
	"ratelimit-reset",
	"ratelimit-policy",
	"x-ratelimit-limit",
	"x-ratelimit-remaining",
	"x-ratelimit-reset",
	"retry-after",
];

export function describeRetryAfter(
	value: string | undefined,
): string | undefined {
	if (!value) return undefined;
	if (/^\d+$/.test(value)) return `${value} seconds`;
	const timestamp = Date.parse(value);
	if (Number.isNaN(timestamp)) return `${value} (unrecognized format)`;
	return `${value} (about ${Math.max(0, Math.ceil((timestamp - Date.now()) / 1000))} seconds)`;
}

function rateLimitResetDescription(value: string): string {
	return /^\d+$/.test(value) ? `${value} seconds` : value;
}

function describeHeaders(headers: Record<string, string>): string {
	return RATE_LIMIT_HEADERS.filter((name) => headers[name] !== undefined)
		.map((name) => {
			const value = headers[name];
			if (name === "retry-after") {
				return `retry-after=${describeRetryAfter(value)}`;
			}
			if (name === "ratelimit-reset") {
				return `ratelimit-reset=${rateLimitResetDescription(value)}`;
			}
			return `${name}=${value}`;
		})
		.join(", ");
}

export function addRestRateLimitTests(
	index: number,
	out: Test[],
	api: Api,
	configuration: TrashPandaConfiguration,
	queryParameters: PossibleValues<unknown>[],
	pathParameters: PossibleValues<unknown>[],
	validBodies: TrackingValue<unknown>[],
): number {
	if (!configuration.suites.includes(TestSuites.rest_rate_limits)) return index;
	const method = api.method.toUpperCase();
	if (!SAFE_METHODS[method] && !configuration.restRateLimitMutationsEnabled) {
		return index;
	}

	const requestApi = resolveApiParameters(
		api,
		queryParameters,
		pathParameters,
		0,
	);
	if (!requestApi) return index;

	const body = validBodies[0] ?? {
		value: null,
		pathOfInterest: ".",
		reasonOfInterest: "rate-limit probe",
		series: Series.Valid,
	};
	const budget = configuration.restRateLimitRequests ?? 5;
	index++;
	out.push({
		api: requestApi,
		name: `REST rate limit: ${method} ${api.path} (${budget} request budget)`,
		expectSuccess: true,
		executor: async (token: string): Promise<ApiResponseDetails> => {
			const observations: string[] = [];
			let lastResponse: RestResponse | undefined;
			let received429 = false;
			let failure: string | null = null;

			for (let attempt = 1; attempt <= budget; attempt++) {
				lastResponse = await rest(
					configuration.api,
					token || null,
					requestApi,
					body,
				);
				const headerDescription = describeHeaders(lastResponse.responseHeaders);
				observations.push(
					`request ${attempt}: HTTP ${lastResponse.status}${headerDescription ? `; ${headerDescription}` : ""}`,
				);

				if (lastResponse.status === 429) {
					received429 = true;
					break;
				}
				if (lastResponse.status === -1 || lastResponse.status >= 500) {
					failure = `Rate-limit probe received HTTP ${lastResponse.status} before observing a 429`;
					break;
				}
				if (lastResponse.status < 200 || lastResponse.status >= 300) {
					failure = `Rate-limit probe received unexpected HTTP ${lastResponse.status}`;
					break;
				}
			}

			if (!failure && configuration.restRateLimitExpect429 && !received429) {
				failure = `Expected HTTP 429 within ${budget} requests but no rate limit was observed`;
			}
			if (!lastResponse) {
				throw new Error("Rate-limit probe did not issue any requests");
			}
			return {
				...lastResponse,
				body,
				url: configuration.api + requestApi.path,
				cause: failure,
				observation: observations.join("; "),
			};
		},
		errors: [],
	});
	return index;
}
