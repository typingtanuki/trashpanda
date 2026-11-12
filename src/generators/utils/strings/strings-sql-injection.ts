import type { TrackingValue } from "../../possible-values";
import { Series } from "../../series";

export function stringsSqlInjection(
	parameterName: string,
): TrackingValue<string>[] {
	return [
		"' OR '1'='1",
		"' AND '1'='2",
		'" OR "1"="1',
		'" AND "1"="2',
		"') OR ('1'='1",
		"') AND ('1'='2",
	].map((value: string) => {
		return {
			value,
			pathOfInterest: parameterName,
			reasonOfInterest: "SQL Injection",
			series: Series.ValidInjectionAttempt,
		};
	});
}
