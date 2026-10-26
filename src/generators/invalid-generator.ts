import {
	type GeneratorConfiguration,
	ParameterLocation,
} from "./generator-configuration";
import type { PossibleValues, TrackingValue } from "./possible-values";
import { AllGenerators, limitVariations } from "./valid-generator";
import { CliManager } from "../utils/cli-manager";
import { Series } from "./series";
import { filterPayloadSize } from "./utils/filter-payload-size";
import { reTrack } from "./utils/re-track.ts";
import type { ParameterDescription } from "../schema/parameter-description";
import type { References } from "../schema/references";
import type { MediaTypeDescription } from "../schema/type-description";
import { TestSuites } from "../utils/configurator";
import { removeValue } from "../utils/list";
import { resolveSchema } from "../utils/swagger-utils";

export function generateInvalidBodies<T>(
	mediaType: MediaTypeDescription | undefined,
	_dbOversizeTest: boolean,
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

	const values = makeInvalid<T>(
		{
			schema: targetBody,
			in: "body",
			name: "body",
			required: true,
		},
		{
			parameterLocation: ParameterLocation.Body,
			refs,
			suites: removeValue(tests, TestSuites.large_payloads),
		},
	);
	return filterPayloadSize(values.values);
}

export function makeInvalid<T>(
	parameter: ParameterDescription,
	config: GeneratorConfiguration,
): PossibleValues<T> {
	return {
		parameter,
		values: makeInvalidValues(parameter, config, 0),
	};
}

export function makeInvalidValues<T>(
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
				generator.makeInvalid({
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
				({ value }) => typeof value !== "string" || !expression.test(value),
			);
		} catch {
			CliManager.warn(`Ignoring invalid schema pattern for ${parameter.name}`);
		}
	}

	if (
		parameter.schema?.nullable !== true &&
		parameter.schema?.type !== undefined &&
		!matchingValues.some(({ value }) => value === null)
	) {
		matchingValues.push({
			value: null as T,
			pathOfInterest: parameter.name,
			reasonOfInterest: "Null for non-nullable schema",
			series: Series.WrongType,
		});
	}

	if (!matched) {
		CliManager.log("No generator found for invalid value generation:");
		CliManager.log({
			Type: "unknown",
			value: { parameter, config, depth },
		});
	}

	return limitVariations(matchingValues);
}
