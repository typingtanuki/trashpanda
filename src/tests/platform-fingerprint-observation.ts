import type { RestResponse } from "../utils/rest";

const PLATFORM_FINGERPRINTS: Array<
	[string, (name: string, value: string) => boolean]
> = [
	[
		"Express",
		(name, value) => name === "x-powered-by" && /^express$/i.test(value),
	],
	["ASP.NET", (name) => /^x-aspnet(?:mvc)?-version$/i.test(name)],
	[
		"Drupal",
		(name, value) =>
			name === "x-drupal-cache" ||
			(name === "x-generator" && /\bdrupal\b/i.test(value)),
	],
	[
		"AWS API Gateway",
		(name) => /^(?:x-amzn-requestid|x-amz-apigw-id)$/i.test(name),
	],
	["Azure API Management", (name) => name === "apim-request-id"],
];

export function inspectPlatformFingerprints(
	response: RestResponse,
	enabled: boolean,
): string[] {
	if (!enabled) return [];
	const headers = Object.entries(response.responseHeaders).map(
		([name, value]) => [name.toLowerCase(), value] as const,
	);
	return PLATFORM_FINGERPRINTS.flatMap(([platform, matches]) =>
		headers.some(([name, value]) => matches(name, value))
			? [
					`Response headers suggest ${platform}; verify the fingerprint and platform configuration manually`,
				]
			: [],
	);
}
