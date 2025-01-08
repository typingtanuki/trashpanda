import { Api } from './api';
import { CliManager } from './cli-manager';
import { FileReporter } from './file-reporter';
import { safeStringify } from './safe-stringify';
import { sleep } from './test-runner';
import { TrackingValue } from '../generators/possible-values';
import { OPTIONAL_BLANK } from '../generators/valid-generator';

export interface RestResponse {
  status: number;
  statusText: string;
  responseText: string;
  headers: Record<string, string>;
  responseHeaders: Record<string, string>;
  duration: number;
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

  if (body.value && body.value !== OPTIONAL_BLANK) {
    config.body = safeStringify(body.value);
  }

  const start = Date.now();

  const url = baseUrl + api.path;

  let retries = 30;

  let response: Response | null = null;
  let lastError: unknown = null;
  while (retries > 0) {
    retries--;
    try {
      response = await fetch(url, config);
      break;
    } catch (error) {
      lastError = error;
      await sleep(100);
      CliManager.warn('Connection issue, retrying');
    }
  }

  if (!response) {
    return {
      status: -1,
      statusText: String(lastError),
      responseText: 'No response',
      headers,
      responseHeaders: {},
      duration: Date.now() - start,
    };
  }

  const duration = Date.now() - start;
  const responseHeaders: Record<string, string> = {};
  response.headers.forEach((value, key) => {
    responseHeaders[key] = value;
  });

  const responseText = await response.text();

  const out: RestResponse = {
    status: response.status,
    statusText: response.statusText,
    responseText,
    headers,
    responseHeaders,
    duration,
  };
  FileReporter.append('\n');
  FileReporter.append(api.method.toUpperCase() + ' ' + url + '\n');
  FileReporter.append('HEADERS: \n');
  FileReporter.append(safeStringify(headers, null, 4) + '\n');
  FileReporter.append('BODY: \n');
  FileReporter.append(safeStringify(body, null, 4) + '\n');
  FileReporter.append('RESPONSE: \n');
  FileReporter.append(safeStringify(out, null, 4) + '\n');
  FileReporter.append('\n');
  return out;
}
