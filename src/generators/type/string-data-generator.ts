import { TypeType } from "../../schema/type-description";
import { CliManager } from "../../utils/cli-manager";
import type { WildType } from "../../utils/data-builder";
import type { DataGenerator, DataGeneratorProperties } from "../data-generator";
import type { TrackingValue } from "../possible-values";
import { invalidStrings } from "../utils/invalid-strings";
import { allStrings } from "../utils/strings/all-strings";
import { validStrings } from "../utils/valid-strings";

export class StringDataGenerator implements DataGenerator<string> {
	canHandle(properties: DataGeneratorProperties): boolean {
		return properties.parameter.schema?.type === TypeType.String;
	}

	makeValid(properties: DataGeneratorProperties): TrackingValue<string>[] {
		const format = properties.parameter.schema?.format;
		const minLength = properties.parameter.schema?.minLength;
		const maxLength = properties.parameter.schema?.maxLength;

		const trimmed = format === "trimmed-string";

		if (format && format !== "trimmed-string") {
			CliManager.log(`Unknown string format: ${format}`);
			return validStrings(
				properties.parameter.name,
				properties.config,
				minLength,
				minLength,
				false,
				properties.suites,
			);
		}

		return validStrings(
			properties.parameter.name,
			properties.config,
			minLength,
			maxLength,
			trimmed,
			properties.suites,
		);
	}

	makeInvalid(properties: DataGeneratorProperties): TrackingValue<WildType>[] {
		const format = properties.parameter.schema?.format;
		const minLength = properties.parameter.schema?.minLength;
		const maxLength = properties.parameter.schema?.maxLength;

		const trimmed = format === "trimmed-string";

		if (format && format !== "trimmed-string") {
			CliManager.log(`Unknown string format: ${format}`);
			return invalidStrings(
				properties.parameter.name,
				properties.config,
				minLength,
				maxLength,
				false,
				properties.suites,
			);
		}
		const invalid = invalidStrings(
			properties.parameter.name,
			properties.config,
			minLength,
			maxLength,
			trimmed,
			properties.suites,
		);
		if (!properties.parameter.schema?.pattern) return invalid;

		try {
			const pattern = new RegExp(properties.parameter.schema.pattern);
			const patternFailures = allStrings(
				properties.parameter.name,
				minLength,
				maxLength,
				properties.suites,
			).filter(
				({ value }) =>
					value.length >= (minLength ?? 0) &&
					value.length <= (maxLength ?? Number.POSITIVE_INFINITY) &&
					!pattern.test(value),
			);
			return [...invalid, ...patternFailures];
		} catch {
			return invalid;
		}
	}
}
