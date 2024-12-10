import { CliManager } from '../utils/cli-manager';
import { AllGenerators } from './valid-generator';
import { GeneratorConfiguration } from './generator-configuration';
import { PossibleValues, TrackingValue } from './possible-values';

import { filterPayloadSize } from './utils/filter-payload-size';
import { reTrack } from './utils/re-track.ts';
import { ParameterDescription } from '../schema/parameter-description';
import { MediaTypeDescription } from '../schema/type-description';
import { References } from '../schema/references';
import { resolveSchema } from '../utils/swagger-utils';

export function generateInvalidBodies<T>(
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

  const values = makeInvalid<T>(
    {
      schema: targetBody,
      in: 'body',
      name: 'body',
      required: true,
    },
    {
      flattensToString: false,
      canBeBlank: true,
      dbOversizeTest,
      refs,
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
    if (generator.canHandle({ parameter, config, depth, refs: config.refs })) {
      matched = true;
      matchingValues = reTrack<T>(
        generator.makeInvalid({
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
