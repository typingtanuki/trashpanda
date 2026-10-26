import { CliManager } from "./cli-manager";
import type { TrashPandaConfiguration } from "./configurator";
import { safeStringify } from "./safe-stringify";
import { sleep } from "./test-runner";

export async function getToken(
	configuration: TrashPandaConfiguration,
): Promise<string> {
	const headers: Record<string, string> = {};
	const config: RequestInit = {
		method: "POST",
		headers,
		signal: AbortSignal.timeout(30_000),
	};

	headers["content-type"] = "application/json; charset=utf-8";
	headers["accept"] = "application/json";
	headers["accept-encoding"] = "gzip, deflate, br, zstd";

	config.body = configuration.loginPayload
		.replaceAll("{username}", configuration.user)
		.replaceAll("{password}", configuration.password);

	const url =
		configuration.protocol === "graphql"
			? configuration.loginEndpoint
				? new URL(configuration.loginEndpoint, configuration.api).toString()
				: configuration.api
			: configuration.api + configuration.loginEndpoint;
	let retries = 3;
	while (retries > 0) {
		retries--;
		try {
			const response = await fetch(url, config);
			if (!response.ok && response.status < 500) {
				throw new Error(`Login failed with HTTP ${response.status}`);
			}

			const payload: { accessToken: string } = await response.json();
			if (payload.accessToken) {
				return `Bearer ${payload.accessToken}`;
			}

			CliManager.error(safeStringify(response, null, 2));
		} catch (error) {
			if (
				error instanceof Error &&
				error.message.startsWith("Login failed with HTTP ")
			) {
				throw error;
			}
			CliManager.error(`Error accessing ${url}`);
			CliManager.error(error);
		}
		await sleep(500);
	}

	throw new Error("Could not get auth token");
}
