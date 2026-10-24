import ansiColors from 'ansi-colors';

import {type Bar, CliManager} from './cli-manager';
import type {TrashPandaConfiguration} from './configurator';
import {getToken} from './rest-token';
import type {ApiResponseDetails, Test, TestsForApi} from './types';

export async function runTestsForApi(
    apiBar: Bar | null,
    testBar: Bar | null,
    failBar: Bar | null,
    tests: TestsForApi,
    methods: string[],
    api: string,
    configuration: TrashPandaConfiguration,
): Promise<number> {
    const context: TestRunnerContext = {
        token: configuration.hasAuth ? await getToken(configuration) : '',
        failedTypes: new Set(),
        slowestApi: 0,
        totalTests: 0,
        totalFailedTests: 0,
        failedTests: 0,
        success: true,
    };
    let tokenTime = Date.now();

    for (const method of methods) {
        apiBar?.update(
            `${ansiColors.yellow.bold(method.toUpperCase().padEnd('DELETE'.length, ' '))} ${api}`,
        );

        for (const test of tests[api][method]) {
            testBar?.ping();
            failBar?.ping();

            testBar?.increment();
            context.totalTests++;

            if (Date.now() - tokenTime > 1000 * 60 * 30) {
                context.token = await getToken(configuration);
                tokenTime = Date.now();
            }

            await runSingleTest(failBar, test, api, method, context);
        }

        const isSlow = context.slowestApi > 3000;

        let prefix = ansiColors.green.bold('✓');
        if (!context.success) {
            prefix = ansiColors.red.bold('☓');
        } else if (isSlow) {
            prefix = ansiColors.yellow.bold('!');
        }
        CliManager.log(
            `${prefix} ${ansiColors.yellow.bold(method.toUpperCase().padEnd('DELETE'.length, ' '))} ${api} ${context.failedTests}/${context.totalTests}`,
        );
        if (isSlow) {
            CliManager.log(
                `   Slowest call: ${ansiColors.yellow.bold(String(context.slowestApi))}ms`,
            );
        }
    }
    return context.totalFailedTests;
}

interface TestRunnerContext {
    token: string;
    slowestApi: number;
    failedTypes: Set<string>;
    success: boolean;
    failedTests: number;
    totalFailedTests: number;
    totalTests: number;
}

async function runSingleTest(
    failBar: Bar | null,
    test: Test,
    api: string,
    method: string,
    context: TestRunnerContext,
): Promise<void> {
    const response: ApiResponseDetails = await test.executor(context.token);
    if ((response.duration ?? 0) > context.slowestApi) {
        context.slowestApi = response.duration ?? 0;
    }

    if (response.cause) {
        if (context.failedTypes.has(response.cause)) {
            CliManager.warn(
                `  ${ansiColors.yellow.bold(method.toUpperCase().padEnd('DELETE'.length, ' '))} ${api} ${response.cause}`,
            );
        }
        context.failedTypes.add(response.cause);
        handleTestError(failBar, test, response);
        context.success = false;
        context.failedTests++;
        context.totalFailedTests++;
    }
}

function handleTestError(
    failBar: Bar | null,
    test: Test,
    response: ApiResponseDetails,
): void {
    const authType =
        test.api.securityHeaders.length > 0 ? 'Secured' : 'Unsecured';
    const expected = test.expectSuccess ? 'Access' : 'Reject';

    const testName = `${test.api.method.toUpperCase()} ${test.api.path} (${authType}) ${test.name}=${expected}`;

    test.errors.push({
        testName,
        test,
        response,
    });

    failBar?.increment();
}

export async function sleep(timeout: number): Promise<void> {
    return new Promise((resolve) => {
        setTimeout(resolve, timeout);
    });
}
