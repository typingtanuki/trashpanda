import type { TrackingValue } from "../../possible-values";
import { Series } from "../../series";

function injectionValues(
	parameterName: string,
	reasonOfInterest: string,
	values: string[],
): TrackingValue<string>[] {
	return values.map((value) => ({
		value,
		pathOfInterest: parameterName,
		reasonOfInterest,
		series: Series.ValidInjectionAttempt,
	}));
}

export function stringsNoSqlInjection(
	parameterName: string,
): TrackingValue<string>[] {
	return injectionValues(parameterName, "NoSQL Injection", [
		'{"$ne":null}',
		'{"$gt":""}',
		'{"$where":"return true"}',
	]);
}

export function stringsTemplateInjection(
	parameterName: string,
): TrackingValue<string>[] {
	return injectionValues(parameterName, "Template Injection", [
		"{{7*7}}",
		"$" + "{7*7}",
		"#{7*7}",
		"<%= 7*7 %>",
	]);
}
