import type {Api} from './api';
import {CliManager} from './cli-manager';
import {FileReporter} from './file-reporter';
import {safeStringify} from './safe-stringify';
import {sleep} from './test-runner';
import type {TrackingValue} from '../generators/possible-values';
import {OPTIONAL_BLANK} from '../generators/valid-generator';

export interface RestResponse {
    status: number;
    statusText: string;
    responseText: string;
    headers: Record<string, string>;
    responseHeaders: Record<string, string>;
    duration: number;
}

export function shouldSendBody(value: unknown): boolean {
    return value !== null && value !== undefined && value !== OPTIONAL_BLANK;
}

export function redactHeaders(headers: Record<string, string>): Record<string, string> {
    return Object.fromEntries(
        Object.entries(headers).map(([name, value]) => [
            name,
            name.toLowerCase() === 'authorization' ? '[REDACTED]' : value,
        ]),
    );
}

export async function rest(
    baseUrl: string,
    token: string | null,
    api: Api,
    body: TrackingValue<unknown>,
): Promise<RestResponse> {
    const headers: Record<string, string> = {
        'content-type': 'application/json; charset=utf-8',
        'accept': 'application/json',
        'accept-encoding': 'gzip, deflate, br, zstd',
    };

    if (token) {
        const header = 'Authorization';
        headers[header] = token;
    }

    const config: RequestInit = {
        method: api.method.toUpperCase(),
        headers,
        signal: AbortSignal.timeout(30_000),
    };


    if (shouldSendBody(body.value)) {
        config.body = safeStringify(body.value);
    }

    const start = Date.now();

    const url = baseUrl + api.path;

    let retries = ['GET', 'HEAD', 'OPTIONS'].includes(config.method ?? '') ? 30 : 1;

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
            CliManager.warn(safeStringify(error));
        }
    }

    if (!response) {
        return {
            status: -1,
            statusText: String(lastError),
            responseText: 'No response',
            headers: redactHeaders(headers),
            responseHeaders: {},
            duration: Date.now() - start,
        };
    }

    const duration = Date.now() - start;
    const responseHeaders: Record<string, string> = {};
    response.headers.forEach((value, key) => {
        responseHeaders[key] = value;
    });

    let responseText: string;
    try {
        const reader = response.body?.getReader();
        const chunks: Uint8Array[] = [];
        let size = 0;
        while (reader) {
            const { done, value } = await reader.read();
            if (done) break;
            size += value.byteLength;
            if (size > 10 * 1024 * 1024) {
                await reader.cancel();
                return {
                    status: -1,
                    statusText: 'Response exceeds 10 MiB limit',
                    responseText: 'Response body exceeds 10 MiB limit',
                    headers: redactHeaders(headers),
                    responseHeaders,
                    duration,
                };
            }
            chunks.push(value);
        }
        responseText = new TextDecoder().decode(Buffer.concat(chunks));
    } catch (error) {
        return {
            status: -1,
            statusText: `Could not read response: ${String(error)}`,
            responseText: 'Response body could not be read',
            headers: redactHeaders(headers),
            responseHeaders,
            duration,
        };
    }

    const out: RestResponse = {
        status: response.status,
        statusText: response.statusText,
        responseText,
        headers: redactHeaders(headers),
        responseHeaders,
        duration,
    };
    FileReporter.restReporter.append('\n');
    FileReporter.restReporter.append(api.method.toUpperCase() + ' ' + url + '\n');
    FileReporter.restReporter.append('HEADERS: \n');
    FileReporter.restReporter.append(safeStringify(redactHeaders(headers), null, 4) + '\n');
    FileReporter.restReporter.append('BODY: \n');
    FileReporter.restReporter.append(safeStringify(body, null, 4) + '\n');
    FileReporter.restReporter.append('RESPONSE: \n');
    FileReporter.restReporter.append(safeStringify(out, null, 4) + '\n');
    FileReporter.restReporter.append('\n');
    return out;
}
