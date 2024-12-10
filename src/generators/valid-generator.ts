import { CliManager } from '../utils/cli-manager';
import { ArrayDataGenerator } from './type/array-data-generator';
import { BooleanDataGenerator } from './type/boolean-data-generator';
import { EnumDataGenerator } from './type/enum-data-generator';
import { AllOfDataGenerator } from './type/all-of-data-generator';
import { AnyOfDataGenerator } from './type/any-of-data-generator';
import { OneOfDataGenerator } from './type/one-of-data-generator';
import { StringDataGenerator } from './type/string-data-generator';
import { StringUuidDataGenerator } from './type/string-uuid-data-generator';
import { StringEmailDataGenerator } from './type/string-email-data-generator';
import { StringUrlDataGenerator } from './type/string-url-data-generator';
import { StringPasswordDataGenerator } from './type/string-password-data-generator';
import { StringDateTimeDataGenerator } from './type/string-date-time-data-generator';
import { StringBase64DataGenerator } from './type/string-base64-data-generator';
import { NumberDataGenerator } from './type/number-data-generator';
import { GeneratorConfiguration } from './generator-configuration';
import { PossibleValues, TrackingValue } from './possible-values';
import { ObjectDataGenerator } from './type/object-data-generator';

import { filterPayloadSize } from './utils/filter-payload-size';
import { reTrack } from './utils/re-track.ts';
import { ParameterDescription } from '../schema/parameter-description';
import { MediaTypeDescription } from '../schema/type-description';
import { resolveSchema } from '../utils/swagger-utils';
import { References } from '../schema/references';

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
];

export function generateValidBodies<T>(
  mediaType: MediaTypeDescription | undefined,
  dbOversizeTest: boolean,
  refs: References,
): TrackingValue<T>[] {
  if (!mediaType) {
    return [];
  }

  const targetBody = resolveSchema(
    mediaType?.content?.['application/json'],
    refs,
  );

  if (!targetBody) {
    return [];
  }

  const values = makeValid<T>(
    {
      schema: targetBody,
      in: 'body',
      name: 'body',
      required: true,
    },
    {
      canBeBlank: true,
      flattensToString: false,
      dbOversizeTest,
      refs,
    },
  );
  return filterPayloadSize(values.values);
}

export function makeValid<T>(
  parameter: ParameterDescription,
  config: GeneratorConfiguration,
): PossibleValues<T> {
  return {
    parameter,
    values: makeValidValues(parameter, config, 0),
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
    if (generator.canHandle({ parameter, config, depth, refs: config.refs })) {
      matched = true;
      matchingValues = reTrack<T>(
        generator.makeValid({
          parameter,
          config,
          depth,
          refs: config.refs,
        }),
      );
      break;
    }
  }

  if (!matched) {
    CliManager.log({
      Type: 'unknown',
      value: { parameter, config, depth },
    });
  }

  return matchingValues;
}
