import { TestSuites } from "../utils/configurator";
import { resolveApiParameters } from "../utils/api";
import type { TrashPandaConfiguration } from "../utils/configurator";
import type { Test, TestGeneratorParameters } from "../utils/types";
import { checkValidation } from "./check-validation";
import { safeStringify } from "../utils/safe-stringify";

export function addMalformedRequestTests(
	index: number,
	out: Test[],
	parameters: TestGeneratorParameters,
	configuration: TrashPandaConfiguration,
): number {
	if (
		!configuration.suites.includes(TestSuites.malformed_requests) ||
		!parameters.api.body.content?.["application/json"]
	) {
		return index;
	}

	const api = resolveApiParameters(
		parameters.api,
		parameters.validQueryParameterVariations,
		parameters.validPathParameterVariations,
		0,
	);
	if (!api) return index;

	const validBody = parameters.validBodies[0]?.value;
	const cases: Array<{ name: string; contentType: string; body: string }> = [
		{
			name: "Malformed JSON body",
			contentType: "application/json; charset=utf-8",
			body: '{"malformed":',
		},
		{
			name: "Unexpected text/plain content type",
			contentType: "text/plain; charset=utf-8",
			body: safeStringify(validBody ?? {}),
		},
		{
			name: "Unusual Unicode in JSON body",
			contentType: "application/json; charset=utf-8",
			body: JSON.stringify({ probe: "\uD800" }),
		},
	];

	for (const request of cases) {
		out.push({
			api: {
				...api,
				requestContentType: request.contentType,
				rawBody: true,
			},
			name: request.name,
			expectSuccess: false,
			executor: (token: string) =>
				checkValidation(
					{
						...api,
						requestContentType: request.contentType,
						rawBody: true,
					},
					token,
					false,
					{
						value: request.body,
						pathOfInterest: ".",
						reasonOfInterest: request.name,
						series: "invalid",
					},
					configuration,
				),
			errors: [],
		});
	}
	return index + cases.length;
}
