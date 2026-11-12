import type { Api } from "../utils/api";
import type { RestResponse } from "../utils/rest";

function header(response: RestResponse, name: string): string | undefined {
	return Object.entries(response.responseHeaders).find(
		([key]) => key.toLowerCase() === name.toLowerCase(),
	)?.[1];
}

export function inspectSecurityPosture(
	api: Api,
	response: RestResponse,
	baseUrl: string,
	enabled: boolean,
): string[] {
	if (
		!enabled ||
		!["GET", "HEAD", "OPTIONS"].includes(api.method.toUpperCase())
	) {
		return [];
	}

	const observations: string[] = [];
	const origin = api.requestHeaders?.Origin;
	const allowOrigin = header(response, "access-control-allow-origin");
	const allowCredentials =
		header(response, "access-control-allow-credentials")?.toLowerCase() ===
		"true";
	if (origin && allowOrigin === origin && allowCredentials) {
		observations.push(
			"CORS response reflects the probe Origin with credentials enabled; review policy in a browser context",
		);
	}
	if (
		allowOrigin === "*" &&
		allowCredentials &&
		response.status >= 200 &&
		response.status < 300
	) {
		observations.push(
			"CORS response combines wildcard origin with credentials; browsers reject this combination",
		);
	}

	if (
		response.status >= 200 &&
		response.status < 300 &&
		api.securityHeaders.length > 0
	) {
		const cacheControl = header(response, "cache-control")?.toLowerCase() ?? "";
		if (
			/(?:^|,)\s*public\b/.test(cacheControl) ||
			/\bmax-age\s*=\s*[1-9]/.test(cacheControl)
		) {
			observations.push(
				"Authenticated API response permits caching; review whether its data is sensitive",
			);
		}
	}

	if (
		response.status >= 200 &&
		response.status < 300 &&
		/^https:/i.test(baseUrl)
	) {
		if (!header(response, "strict-transport-security")) {
			observations.push(
				"HTTPS API response omits Strict-Transport-Security; review deployment policy",
			);
		}
		if (
			!header(response, "x-content-type-options") &&
			/\bapplication\/json\b/i.test(header(response, "content-type") ?? "")
		) {
			observations.push(
				"JSON API response omits X-Content-Type-Options; review content-sniffing policy",
			);
		}
	}

	if (/^http:/i.test(baseUrl)) {
		observations.push(
			"API uses cleartext HTTP; credentials and request data are not protected in transit",
		);
	}

	return observations;
}
