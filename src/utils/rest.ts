import { Api } from './api';
import { FileReporter } from './file-reporter';
import { TrackingValue } from '../generators/possible-values';

export interface RestResponse {
  status: number;
  statusText: string;
  responseText: string;
  headers: Record<string, string>;
}

export async function rest(
  baseUrl: string,
  token: string | null,
  api: Api,
  body: TrackingValue<unknown>,
): Promise<RestResponse> {
  const headers: Record<string, string> = {};
  const config: RequestInit = {
    method: api.method.toUpperCase(),
    headers,
  };

  headers['content-type'] = 'application/json; charset=utf-8';
  headers['accept'] = 'application/json';
  headers['accept-encoding'] = 'gzip, deflate, br, zstd';

  if (token) {
    const header = 'Authorization';
    headers[header] = token;
  }

  if (body.value) {
    config.body = JSON.stringify(body.value);
  }

  const url = baseUrl + api.path;
  let response;
  try {
    response = await fetch(url, config);
  } catch (error) {
    return {
      status: -1,
      statusText: String(error),
      responseText: 'No response',
      headers,
    };
  }

  const responseText = await response.text();

  const out: RestResponse = {
    status: response.status,
    statusText: response.statusText,
    responseText,
    headers,
  };
  FileReporter.append('\n');
  FileReporter.append(api.method.toUpperCase() + ' ' + url + '\n');
  FileReporter.append('HEADERS: \n');
  FileReporter.append(JSON.stringify(headers, null, 4) + '\n');
  FileReporter.append('BODY: \n');
  FileReporter.append(JSON.stringify(body, null, 4) + '\n');
  FileReporter.append('RESPONSE: \n');
  FileReporter.append(JSON.stringify(out, null, 4) + '\n');
  FileReporter.append('\n');
  return out;
}
