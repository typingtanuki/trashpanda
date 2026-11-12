import { TestSuites } from "../../../utils/configurator";
import type { TrackingValue } from "../../possible-values";
import { Series } from "../../series";

export function stringsCommandInjection(
	parameterName: string,
	tests: TestSuites[],
): TrackingValue<string>[] {
	if (
		!tests.includes(TestSuites.side_injection) &&
		!tests.includes(TestSuites.rest_injection_errors)
	) {
		return [];
	}
	return [
		"; echo TP_PROBE",
		"`echo TP_PROBE`",
		"$(echo TP_PROBE)",
		'@{[system "echo TP_PROBE"]}',
		"eval(\"puts 'TP_PROBE'\")",
		'System("echo TP_PROBE")',
		"`printf TP_PROBE`",
		'Kernel.exec("echo TP_PROBE")',
		"printf TP_PROBE",
		"%x('echo TP_PROBE')",
	].map((str: string): TrackingValue<string> => {
		return {
			value: str,
			pathOfInterest: parameterName,
			reasonOfInterest: "Command Injection",
			series: Series.ValidInjectionAttempt,
		};
	});
}
