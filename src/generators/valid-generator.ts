import {
	blankIsSpecial,
	type GeneratorConfiguration,
	ParameterLocation,
} from "./generator-configuration";
import type { PossibleValues, TrackingValue } from "./possible-values";
import { Series } from "./series";
import { CliManager } from "../utils/cli-manager";
import { AllOfDataGenerator } from "./type/all-of-data-generator";
import { AnyOfDataGenerator } from "./type/any-of-data-generator";
import { ArrayDataGenerator } from "./type/array-data-generator";
import { BooleanDataGenerator } from "./type/boolean-data-generator";
import { EnumDataGenerator } from "./type/enum-data-generator";
import { NumberDataGenerator } from "./type/number-data-generator";
import { ObjectDataGenerator } from "./type/object-data-generator";
import { OneOfDataGenerator } from "./type/one-of-data-generator";
import { StringBase64DataGenerator } from "./type/string-base64-data-generator";
import { StringDataGenerator } from "./type/string-data-generator";
import { StringDateTimeDataGenerator } from "./type/string-date-time-data-generator";
import { StringEmailDataGenerator } from "./type/string-email-data-generator";
import { StringPasswordDataGenerator } from "./type/string-password-data-generator";
import { StringUrlDataGenerator } from "./type/string-url-data-generator";
import { StringUuidDataGenerator } from "./type/string-uuid-data-generator";
import { filterPayloadSize } from "./utils/filter-payload-size";
import { reTrack } from "./utils/re-track.ts";
import type { ParameterDescription } from "../schema/parameter-description";
import type { References } from "../schema/references";
import type { MediaTypeDescription } from "../schema/type-description";
import { TestSuites } from "../utils/configurator";
import { removeValue, shuffle } from "../utils/list";
import { resolveSchema } from "../utils/swagger-utils";
import { UnknownDataGenerator } from "./type/unknown-data-generator";

export const OPTIONAL_BLANK = "OPTIONAL_BLANK";

export const AllGenerators = [
	new ObjectDataGenerator(),
	new ArrayDataGenerator(),
	new BooleanDataGenerator(),
	new EnumDataGenerator(),
	new AllOfDataGenerator(),
	new AnyOfDataGenerator(),
	new OneOfDataGenerator(),
	new StringBase64DataGenerator(),
	new StringUuidDataGenerator(),
	new StringEmailDataGenerator(),
	new StringUrlDataGenerator(),
	new StringPasswordDataGenerator(),
	new StringDateTimeDataGenerator(),
	new StringDataGenerator(), // Put the sub-formats of string before this
	new NumberDataGenerator(),
	new UnknownDataGenerator(),
];

export function generateValidBodies<T>(
	mediaType: MediaTypeDescription | undefined,
	includePayloadSuites: boolean,
	refs: References,
	tests: TestSuites[],
): TrackingValue<T>[] {
	if (!mediaType) {
		return [];
	}

	const targetBody = resolveSchema(
		mediaType?.content?.["application/json"],
		refs,
	);

	if (!targetBody) {
		return [];
	}

	const values = makeValid<T>(
		{
			schema: targetBody,
			in: "body",
			name: "body",
			required: true,
		},
		{
			parameterLocation: ParameterLocation.Body,
			refs,
			suites: includePayloadSuites
				? tests
				: removeValue(
						removeValue(tests, TestSuites.large_payloads),
						TestSuites.xlarge_payloads,
					),
		},
	);
	return filterPayloadSize(values.values);
}

export function makeValid<T>(
	parameter: ParameterDescription,
	config: GeneratorConfiguration,
): PossibleValues<T> {
	const values: TrackingValue<T>[] = makeValidValues(parameter, config, 0);
	if (
		parameter.required === false &&
		!blankIsSpecial(config.parameterLocation)
	) {
		values.push({
			value: OPTIONAL_BLANK as T,
			pathOfInterest: parameter.name,
			reasonOfInterest: "required=false",
			series: Series.ValidCornerCase,
		});
	}
	return {
		parameter,
		values: values,
	};
}

export function makeValidValues<T>(
	parameter: ParameterDescription,
	config: GeneratorConfiguration,
	depth: number,
): TrackingValue<T>[] {
	let matchingValues: TrackingValue<T>[] = [];
	let matched = false;
	for (const generator of AllGenerators) {
		if (
			generator.canHandle({
				parameter,
				config,
				depth,
				refs: config.refs,
				suites: config.suites,
			})
		) {
			matched = true;
			matchingValues = reTrack<T>(
				generator.makeValid({
					parameter,
					config,
					depth,
					refs: config.refs,
					suites: config.suites,
				}),
			);
			break;
		}
	}

	const pattern = parameter.schema?.pattern;
	if (parameter.schema?.type === "string" && pattern) {
		try {
			const expression = new RegExp(pattern);
			matchingValues = matchingValues.filter(
				({ value }) => typeof value === "string" && expression.test(value),
			);
		} catch {
			CliManager.warn(`Ignoring invalid schema pattern for ${parameter.name}`);
		}
	}

	if (
		parameter.schema?.nullable &&
		!matchingValues.some(({ value }) => value === null)
	) {
		matchingValues.push({
			value: null as T,
			pathOfInterest: parameter.name,
			reasonOfInterest: "Nullable",
			series: Series.ValidCornerCase,
		});
	}

	if (!matched) {
		CliManager.log("No generator found for valid value generation:");
		CliManager.log({
			Type: "unknown",
			value: { parameter, config, depth },
		});
	}

	return limitVariations(matchingValues);
}

export function limitVariations<T>(values: T[]): T[] {
	const maxVariations = 6000;
	if (values.length < maxVariations) {
		return values;
	}
	shuffle(values);
	return values.slice(0, maxVariations);
}
