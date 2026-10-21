import {Api} from "../utils/api";
import {TrackingValue} from "../generators/possible-values";
import {TestSuites, TrashPandaConfiguration} from "../utils/configurator";
import {RestResponse} from "../utils/rest";
import {errorReporter} from "./check-validation";

export class PerformanceChecker {
    static readonly performanceMap:Record<string, number[]> = {};

    static checkPerformance(
        api: Api,
        token: string,
        expectSuccess: boolean,
        body: TrackingValue<unknown>,
        configuration: TrashPandaConfiguration,
        response: RestResponse
    ): string | null {
        if (!configuration.suites.includes(TestSuites.performance)) {
            return null;
        }

        const durations = [...(PerformanceChecker.performanceMap[api.path] ?? []), response.duration];
        PerformanceChecker.performanceMap[api.path] = durations;

        const sum = durations.reduce((a, b) => a + b, 0);
        const avg = sum / durations.length;

        if (response.duration > api.duration) {
            return errorReporter(
                `Performance issue, duration ${response.duration}ms against API ${api.duration}ms`,
                api,
                token,
                expectSuccess,
                body,
                configuration,
                response
            );
        }

        return null;
    }
}