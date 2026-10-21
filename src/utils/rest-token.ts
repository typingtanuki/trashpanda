import { CliManager } from './cli-manager';
import { TrashPandaConfiguration } from './configurator';
import { safeStringify } from './safe-stringify';
import { sleep } from './test-runner';

export async function getToken(
  configuration: TrashPandaConfiguration,
): Promise<string> {
  const headers: Record<string, string> = {};
  const config: RequestInit = {
    method: 'POST',
    headers,
  };

  headers['content-type'] = 'application/json; charset=utf-8';
  headers['accept'] = 'application/json';
  headers['accept-encoding'] = 'gzip, deflate, br, zstd';

  config.body = configuration.loginPayload
    .replaceAll('{username}', configuration.user)
    .replaceAll('{password}', configuration.password);

  const url = configuration.api + configuration.loginEndpoint;
  let retries = 30;
  while (retries > 0) {
    retries--;
    try {
      const response = await fetch(url, config);

      const payload: { accessToken: string } = await response.json();
      if (payload.accessToken) {
        return 'Bearer ' + payload.accessToken;
      }

      CliManager.error(safeStringify(response, null, 2));
    } catch (error) {
      CliManager.error(`Error accessing ${url}`);
      CliManager.error(error);
    }
    await sleep(5000);
  }

  throw new Error('Could not get auth token');
}
