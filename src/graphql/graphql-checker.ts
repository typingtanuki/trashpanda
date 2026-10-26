import { rest } from "../utils/rest";
import { safeStringify } from "../utils/safe-stringify";
import type { Api } from "../utils/api";
import type { TrackingValue } from "../generators/possible-values";
import {
	TestSuites,
	type TrashPandaConfiguration,
} from "../utils/configurator";
import { FileReporter } from "../utils/file-reporter";
import type { ApiResponseDetails } from "../utils/types";

export async function checkGraphQL(
	api: Api,
	token: string,
	request: unknown,
	body: TrackingValue<unknown>,
	expectGraphQLErrors: boolean | "observe",
	configuration: TrashPandaConfiguration,
	rawBody = false,
	observationKind?: "schema" | "suggestion" | "injection",
): Promise<ApiResponseDetails> {
	const requestApi = {
		...api,
		path: "",
		requestContentType: "application/json; charset=utf-8",
		rawBody,
	};
	const response = await rest(configuration.api, token, requestApi, {
		...body,
		value: request,
	});

	let graphQLErrors: unknown[] | undefined;
	let parsedResponse: unknown;
	let observation: string | undefined;
	try {
		parsedResponse = JSON.parse(response.responseText);
		if (
			parsedResponse &&
			typeof parsedResponse === "object" &&
			"errors" in parsedResponse &&
			Array.isArray(parsedResponse.errors)
		) {
			graphQLErrors = parsedResponse.errors;
		}
	} catch {
		// Non-JSON error responses can still be a valid HTTP-level rejection.
	}

	let cause: string | null = null;
	if (response.status === -1 || response.status >= 500) {
		cause = `GraphQL transport failure: ${response.status} ${response.statusText}`;
	} else if (expectGraphQLErrors === true) {
		if (!(response.status >= 400 || (graphQLErrors?.length ?? 0) > 0)) {
			cause = "Expected GraphQL errors, but the request was accepted";
		}
	} else if (
		expectGraphQLErrors !== "observe" &&
		(response.status < 200 || response.status >= 300)
	) {
		cause = `GraphQL endpoint returned HTTP ${response.status}`;
	} else if (expectGraphQLErrors !== "observe" && graphQLErrors?.length) {
		cause = `GraphQL errors: ${safeStringify(graphQLErrors)}`;
	} else if (expectGraphQLErrors === "observe") {
		const data =
			parsedResponse &&
			typeof parsedResponse === "object" &&
			"data" in parsedResponse
				? parsedResponse.data
				: undefined;
		const schemaFound =
			data &&
			typeof data === "object" &&
			("__schema" in data || "__type" in data);
		if (observationKind === "schema") {
			observation = schemaFound
				? "GraphQL schema introspection was accepted; schema details are discoverable. This is informational, not automatically a vulnerability."
				: "GraphQL schema introspection was rejected or returned no schema details.";
		} else {
			const errors = safeStringify(graphQLErrors ?? parsedResponse);
			if (observationKind === "suggestion") {
				observation = /Did you mean/i.test(errors)
					? "GraphQL validation errors include field suggestions; schema fields may be enumerable."
					: "The unknown-field probe returned no field suggestion.";
			} else {
				observation =
					/stacktrace|stack trace|traceback|SQL syntax|database error|driver error|at .+:[0-9]+/i.test(
						errors,
					)
						? "GraphQL errors may expose backend implementation details; review the returned error response."
						: "No common backend-error disclosure signature was detected; this does not rule out injection.";
			}
		}
	} else if (
		!["application/json", "application/graphql-response+json"].includes(
			(response.responseHeaders["content-type"] ?? "")
				.split(";", 1)[0]
				.trim()
				.toLowerCase(),
		)
	) {
		cause = `Unexpected GraphQL response Content-Type: ${response.responseHeaders["content-type"] ?? "missing"}`;
	} else if (
		!parsedResponse ||
		typeof parsedResponse !== "object" ||
		!("data" in parsedResponse)
	) {
		cause = "GraphQL response did not contain a data field";
	}

	const responseType = (response.responseHeaders["content-type"] ?? "")
		.split(";", 1)[0]
		.trim()
		.toLowerCase();
	if (
		!cause &&
		!observation &&
		response.status >= 200 &&
		response.status < 300 &&
		parsedResponse !== undefined &&
		!["application/json", "application/graphql-response+json"].includes(
			responseType,
		)
	) {
		cause = `Unexpected GraphQL response Content-Type: ${response.responseHeaders["content-type"] ?? "missing"}`;
	}

	if (
		!cause &&
		configuration.suites.includes(TestSuites.performance) &&
		response.duration > api.duration
	) {
		cause = `Performance issue, duration ${response.duration}ms against GraphQL operation ${api.duration}ms`;
	}

	if (cause) {
		FileReporter.errorReporter.append("-------------------------\n");
		FileReporter.errorReporter.append(`${cause}\n\n`);
		FileReporter.errorReporter.append(`GraphQL operation: ${api.path}\n\n`);
		FileReporter.errorReporter.append(`Request: ${safeStringify(request)}\n\n`);
		FileReporter.errorReporter.append(
			`Response: ${safeStringify(response)}\n\n`,
		);
		FileReporter.errorReporter.append("-------------------------\n\n");
	}

	return {
		...response,
		cause,
		...(observation ? { observation } : {}),
		body,
		url: configuration.api,
	};
}
