import {match, P} from 'ts-pattern';

import type {TrackingValue} from '../generators/possible-values';
import type {Api} from '../utils/api';
import type {TrashPandaConfiguration} from '../utils/configurator';
import {FileReporter} from "../utils/file-reporter";
import {rest, type RestResponse} from '../utils/rest';
import {safeStringify} from '../utils/safe-stringify';
import {checkMissingStatus, isServerFailure, isSuccess,} from '../utils/status-utils';
import type {ApiResponseDetails} from '../utils/types';
import {makeCurlCommand} from "../report/file-reporter";
import {PerformanceChecker} from "./performance-checker";

export function errorReporter(
    cause: string,
    api: Api,
    _token: string,
    expectSuccess: boolean,
    body: TrackingValue<unknown>,
    configuration: TrashPandaConfiguration,
    response: RestResponse): string {
    FileReporter.errorReporter.append('-------------------------\n');
    FileReporter.errorReporter.append(`${cause}\n\n`);
    FileReporter.errorReporter.append(`API: ${api.method} ${api.path}\n\n`);
    FileReporter.errorReporter.append(`Expect success: ${expectSuccess}\n\n`);
    FileReporter.errorReporter.append(`Token: [REDACTED]\n\n`);
    FileReporter.errorReporter.append(`Body: ${safeStringify(body)}\n\n`);
    FileReporter.errorReporter.append(`Configuration: ${safeStringify({ ...configuration, password: '[REDACTED]' })}\n\n`);
    FileReporter.errorReporter.append(`Rest: ${safeStringify(response)}\n\n`);
    FileReporter.errorReporter.append(`cURL: ${makeCurlCommand(api, {
        ...response,
        cause,
        body,
        url: configuration.api + api.path,
    })}\n\n`);
    FileReporter.errorReporter.append('-------------------------\n\n');
    return cause;
}

export async function checkValidation(
    api: Api,
    token: string,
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
                    token,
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
                expectSuccess: false,
            },
            () => {
                return null;
            },
        )
        .with(
            {
                status: 400,
                expectSuccess: true,
            },
            () => {
                return errorReporter(
                    'Validation error on valid payload',
                    api,
                    token,
                    expectSuccess,
                    body,
                    configuration,
                    response
                );
            },
        )
        .with(
            {
                status: 404,
                expectSuccess: P.boolean,
            },
            () => {
                return null;
            },
        )
        .with(
            {
                status: 409,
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
                    `Server crash`,
                    api,
                    token,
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
                expectSuccess: P.boolean,
            },
            (value) => {
                if (api.rootPath === configuration.loginEndpoint) {
                    return null;
                }

                return errorReporter(
                    `Unexpected 401 for ${safeStringify(value)}`,
                    api,
                    token,
                    expectSuccess,
                    body,
                    configuration,
                    response
                );
            },
        )
        .with(
            {
                status: P.when((v) => isSuccess(v, api.method)),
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
                token,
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
            token,
            expectSuccess,
            body,
            configuration,
            response
        );
    }

    const performanceIssue = PerformanceChecker.checkPerformance(
        api,token,expectSuccess,body,configuration,response
    );
cause = cause ?? performanceIssue;

    return {
        ...response,
        cause,
        body,
        url: configuration.api + api.path,
    };
}
