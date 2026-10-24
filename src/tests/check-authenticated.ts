import {match, P} from 'ts-pattern';

import type {TrackingValue} from '../generators/possible-values';
import type {Api} from '../utils/api';
import type {TrashPandaConfiguration} from '../utils/configurator';
import {rest, type RestResponse} from '../utils/rest';
import {safeStringify} from '../utils/safe-stringify';
import {
    checkMissingStatus,
    isServerFailure,
    isSuccess,
    isValidation,
} from '../utils/status-utils';
import type {ApiResponseDetails} from '../utils/types';
import {errorReporter} from "./check-validation";
import {PerformanceChecker} from "./performance-checker";

export async function checkAuthenticated(
    api: Api,
    token: string | null,
    expectSuccess: boolean,
    body: TrackingValue<unknown>,
    configuration: TrashPandaConfiguration,
): Promise<ApiResponseDetails> {
    const response: RestResponse = await rest(
        configuration.api,
        token,
        api,
        body,
    );

    let cause = match({
        status: response.status,
        expectSuccess,
    })
        .with(
            {
                status: -1,
                expectSuccess: P.boolean,
            },
            () => {
                return errorReporter(
                    'Connection failed',
                    api,
                    token ?? 'null',
                    expectSuccess,
                    body,
                    configuration,
                    response
                );
            },
        )
        .with(
            {
                status: 400,
                expectSuccess: P.boolean,
            },
            () => {
                return null;
            },
        )
        .with(
            {
                status: P.when((v) => isServerFailure(v)),
                expectSuccess: P.boolean,
            },
            () => {
                return errorReporter(
                    'Server crash',
                    api,
                    token ?? 'null',
                    expectSuccess,
                    body,
                    configuration,
                    response
                );
            },
        )
        .with(
            {
                status: 401,
                expectSuccess: true,
            },
            (value) => {
                return errorReporter(
                    `Unexpected 401 for ${safeStringify(value)}`,
                    api,
                    token ?? 'null',
                    expectSuccess,
                    body,
                    configuration,
                    response
                );
            },
        )
        .with(
            {
                status: 401,
                expectSuccess: false,
            },
            () => {
                return null;
            },
        )
        .with(
            {
                status: P.number,
                expectSuccess: false,
            },
            (value) => {
                return errorReporter(
                    `Could access API without authentication for ${safeStringify(value)}`,
                    api,
                    token ?? 'null',
                    expectSuccess,
                    body,
                    configuration,
                    response
                );
            },
        )
        .with(
            {
                status: P.when((v) => isSuccess(v, api.method) || isValidation(v)),
                expectSuccess: true,
            },
            () => {
                return null;
            },
        )
        .otherwise((value) => {
            return errorReporter(
                `OK? ${response.status} ${response.responseText} for ${safeStringify(value)}`,
                api,
                token ?? 'null',
                expectSuccess,
                body,
                configuration,
                response
            );
        });

    if (
        cause === null &&
        checkMissingStatus(
            api.possibleStatuses,
            response.status,
            configuration.suites,
        )
    ) {
        // We succeeded, but the status is undocumented
        cause = errorReporter(
            `Status ${response.status} is not in API definition, found ${api.possibleStatuses.join(', ')}`,
            api,
            token ?? 'null',
            expectSuccess,
            body,
            configuration,
            response
        );
    }

    const performanceIssue = PerformanceChecker.checkPerformance(
        api, token ?? 'null', expectSuccess, body, configuration, response
    );
    cause = cause ?? performanceIssue;

    return {
        ...response,
        cause,
        body,
        url: configuration.api + api.path,
    };
}
