import { stringOfLength } from "../../../utils/data-builder";
import { BLANK_CHARS_ADVANCED, BLANK_CHARS_BASIC } from "../valid-strings";
import { stringsCommandInjection } from "./strings-command-injection";
import { stringsInsultChecker } from "./strings-insult-checker";
import { stringsReserved } from "./strings-reserved";
import { stringsScriptInjection } from "./strings-script-injection";
import { stringsSpecialFiles } from "./strings-special-files";
import { stringsSqlInjection } from "./strings-sql-injection";
import {
	stringsNoSqlInjection,
	stringsTemplateInjection,
} from "./strings-api-injection";
import { stringsSymbols } from "./strings-symbols";
import { stringsFilePath } from "./strings-file-path";
import { stringsUnicode } from "./strings-unicode";
import { TestSuites } from "../../../utils/configurator";
import type { TrackingValue } from "../../possible-values";
import { Series } from "../../series";

export function allStrings(
	parameterName: string,
	minLength: number | undefined,
	maxLength: number | undefined,
	tests: TestSuites[],
): TrackingValue<string>[] {
	const out: TrackingValue<string>[] = [
		{
			value: "test",
			pathOfInterest: parameterName,
			reasonOfInterest: "Test",
			series: Series.Valid,
		},
		{
			value: "a",
			pathOfInterest: parameterName,
			reasonOfInterest: "a",
			series: Series.Valid,
		},
		{
			value: "0",
			pathOfInterest: parameterName,
			reasonOfInterest: "Number as string",
			series: Series.Valid,
		},
		{
			value: "あ",
			pathOfInterest: parameterName,
			reasonOfInterest: "Hiragana",
			series: Series.Valid,
		},
		stringOfLength(parameterName, 10),
		stringOfLength(parameterName, 129),
		stringOfLength(parameterName, 257),
		stringOfLength(parameterName, 513),
		stringOfLength(parameterName, 1025),

		...stringsScriptInjection(parameterName, tests),
		...stringsCommandInjection(parameterName, tests),
		...(tests.includes(TestSuites.rest_injection_errors)
			? [
					...stringsSqlInjection(parameterName),
					...stringsNoSqlInjection(parameterName),
					...stringsTemplateInjection(parameterName),
				]
			: []),
		...stringsInsultChecker(parameterName, tests),
		...stringsUnicode(parameterName, tests),
		...stringsFilePath(parameterName, tests),
		...stringsSpecialFiles(parameterName, tests),
		...stringsSymbols(parameterName, tests),
		...stringsReserved(parameterName),
	];

	if (tests.includes(TestSuites.large_payloads)) {
		out.push({
			value: "a".repeat(10_000),
			pathOfInterest: parameterName,
			reasonOfInterest: "10 KB string",
			series: Series.Valid,
		});
	}
	if (tests.includes(TestSuites.xlarge_payloads)) {
		out.push({
			value: "a".repeat(1_000_000),
			pathOfInterest: parameterName,
			reasonOfInterest: "1 MB string",
			series: Series.Valid,
		});
	}

	if (minLength && minLength > 1) {
		out.push(stringOfLength(parameterName, minLength));
	}
	if (maxLength && maxLength > 1) {
		out.push(stringOfLength(parameterName, maxLength));
	}

	if (minLength && minLength > 1) {
		out.push(stringOfLength(parameterName, minLength - 1));
		out.push(stringOfLength(parameterName, minLength));
		out.push(stringOfLength(parameterName, minLength + 1));
	}
	if (maxLength && maxLength > 1) {
		out.push(stringOfLength(parameterName, maxLength - 1));
		out.push(stringOfLength(parameterName, maxLength));
		out.push(stringOfLength(parameterName, maxLength + 1));
		out.push({
			value: "👨‍👩‍👧‍👦".repeat(maxLength - 1),
			series: Series.InvalidSpecial,
			reasonOfInterest:
				"Under max length as character, over max length as code point",
			pathOfInterest: parameterName,
		});
	}

	out.push({
		value: "",
		pathOfInterest: parameterName,
		reasonOfInterest: "Blank",
		series: Series.InvalidCornerCase,
	});
	for (const blankChar of [...BLANK_CHARS_BASIC, ...BLANK_CHARS_ADVANCED]) {
		out.push({
			value: blankChar,
			pathOfInterest: parameterName,
			reasonOfInterest: `Blank ${JSON.stringify(blankChar)}`,
			series: Series.InvalidSpecial,
		});
		out.push({
			value: blankChar.repeat(10),
			pathOfInterest: parameterName,
			reasonOfInterest: `Blank ${JSON.stringify(blankChar)}`,
			series: Series.InvalidSpecial,
		});
		out.push({
			value: blankChar.repeat(100),
			pathOfInterest: parameterName,
			reasonOfInterest: `Blank ${JSON.stringify(blankChar)}`,
			series: Series.InvalidSpecial,
		});
		out.push({
			value: blankChar.repeat(1000),
			pathOfInterest: parameterName,
			reasonOfInterest: `Blank ${JSON.stringify(blankChar)}`,
			series: Series.InvalidSpecial,
		});
	}

	return out;
}
