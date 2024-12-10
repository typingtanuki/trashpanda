import { TrashPandaConfiguration } from './configurator';
import { CliManager } from './cli-manager';

export async function getToken(
  configuration: TrashPandaConfiguration,
): Promise<string> {
  CliManager.log('Getting new auth token...');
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
  const response = await fetch(url, config);

  const payload: { accessToken: string } = await response.json();
  if (!payload.accessToken) {
    CliManager.error(JSON.stringify(response, null, 2));
    throw new Error('Could not get auth token');
  }
  return 'Bearer ' + payload.accessToken;
}
