import { TestSuites } from "../../../utils/configurator";
import type { TrackingValue } from "../../possible-values";
import { Series } from "../../series";

export function stringsFilePath(
	parameterName: string,
	tests: TestSuites[],
): TrackingValue<string>[] {
	if (
		!tests.includes(TestSuites.rest_file_path) ||
		!/file|filename|filepath|path|directory|folder|document/i.test(
			parameterName,
		)
	) {
		return [];
	}

	return [
		"../etc/passwd",
		"../../../../etc/passwd",
		"..%2f..%2f..%2fetc%2fpasswd",
		"..%252f..%252f..%252fetc%252fpasswd",
		"....//....//etc/passwd",
		"..\\..\\Windows\\win.ini",
	].map((value) => ({
		value,
		pathOfInterest: parameterName,
		reasonOfInterest: "File path traversal",
		series: Series.ValidInjectionAttempt,
	}));
}
