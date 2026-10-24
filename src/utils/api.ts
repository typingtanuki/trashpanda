import type {PossibleValues, TrackingValue} from '../generators/possible-values';
import {OPTIONAL_BLANK} from '../generators/valid-generator';
import type {HttpMethods} from '../schema/http-methods';
import type {MediaTypeDescription} from '../schema/type-description';
import type {ParameterDescription} from '../schema/parameter-description';

const DUMMY_PREFIX = 'http://example.com';

function appendQueryParameter(
    params: URLSearchParams,
    parameter: ParameterDescription,
    value: unknown,
): void {
    const style = parameter.style ?? 'form';
    const explode = parameter.explode ?? style === 'form';
    const name = parameter.name;
    const delimiter = style === 'spaceDelimited' ? ' ' : style === 'pipeDelimited' ? '|' : ',';

    if (Array.isArray(value)) {
        if (style === 'form' && explode) {
            for (const item of value) params.append(name, String(item));
        } else {
            params.append(name, value.map(String).join(delimiter));
        }
        return;
    }

    if (value !== null && typeof value === 'object') {
        const entries = Object.entries(value as Record<string, unknown>);
        if (style === 'deepObject') {
            for (const [key, item] of entries) params.append(`${name}[${key}]`, String(item));
        } else if (style === 'form' && explode) {
            for (const [key, item] of entries) params.append(key, String(item));
        } else {
            params.append(name, entries.flatMap(([key, item]) => [key, String(item)]).join(delimiter));
        }
        return;
    }

    params.append(name, String(value));
}

export interface Api {
    path: string;
    rootPath: string;
    duration: number;
    method: HttpMethods;
    securityHeaders: string[];
    possibleStatuses: string[];
    body: MediaTypeDescription;
    resolvedPathParameters: Record<string, TrackingValue<unknown>>;
    resolvedQueryParameters: Record<string, TrackingValue<unknown>>;
}

export function resolveApiParameters(
    api: Api,
    queryParameters: PossibleValues<unknown>[],
    pathParameters: PossibleValues<unknown>[],
    testIndex: number,
): Api | null {
    let url = api.path;
    const resolvedPathParameters: Record<string, TrackingValue<unknown>> = {};
    const resolvedQueryParameters: Record<string, TrackingValue<unknown>> = {};

    for (const pathParameter of pathParameters) {
        const index = testIndex % pathParameter.values.length;
        const value = pathParameter.values[index];
        if (
            value?.value === null ||
            value?.value === undefined ||
            value?.value === OPTIONAL_BLANK
        ) {
            return null;
        }

        url = url.replaceAll(
            '{' + pathParameter.parameter.name + '}',
            String(value.value),
        );
        resolvedPathParameters[pathParameter.parameter.name] = value;
    }

    if (queryParameters.length > 0) {
        const urlBuilder = new URL(DUMMY_PREFIX + url);

        for (const queryParameter of queryParameters) {
            const index = testIndex % queryParameter.values.length;
            const value = queryParameter.values[index];
            if (
                value?.value === null ||
                value?.value === undefined ||
                value?.value === OPTIONAL_BLANK
            ) {
                continue;
            }

            resolvedQueryParameters[queryParameter.parameter.name] = value;
            appendQueryParameter(urlBuilder.searchParams, queryParameter.parameter, value.value);
        }
        return {
            ...api,
            path: urlBuilder.toString().replace(DUMMY_PREFIX, ''),
            resolvedPathParameters,
            resolvedQueryParameters,
        };
    }
    return {
        ...api,
        path: `${url}`,
        resolvedPathParameters,
        resolvedQueryParameters,
    };
}
