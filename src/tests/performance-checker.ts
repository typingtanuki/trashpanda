import {Api} from "../utils/api";
import {TrackingValue} from "../generators/possible-values";
import {TestSuites, TrashPandaConfiguration} from "../utils/configurator";
import {RestResponse} from "../utils/rest";
import {errorReporter} from "./check-validation";

export class PerformanceChecker {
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