import {PossibleValues, TrackingValue} from '../generators/possible-values';
import {OPTIONAL_BLANK} from '../generators/valid-generator';
import {HttpMethods} from '../schema/http-methods';
import {MediaTypeDescription} from '../schema/type-description';

const DUMMY_PREFIX = 'http://example.com';

export interface Api {
    path: string;
    rootPath: string;
    duration: number;
    method: HttpMethods;
    securityHeaders: string[];
    possibleStatuses: number[];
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
        const urlBuilder = new URL(DUMMY_PREFIX + api.path);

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
            urlBuilder.searchParams.append(
                queryParameter.parameter.name,
                String(value.value),
            );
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
