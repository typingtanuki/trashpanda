import { resolveSchemaStrict } from '../../utils/swagger-utils';
import type { DataGenerator, DataGeneratorProperties } from '../data-generator';
import { makeInvalidValues } from '../invalid-generator';
import type { TrackingValue } from '../possible-values';
import { Series } from '../series';
import { makeValidValues } from '../valid-generator';

/**
 * Type matches exactly one of the specified type
 */
export class OneOfDataGenerator<V> implements DataGenerator<V> {
  canHandle(properties: DataGeneratorProperties): boolean {
    return (properties.parameter.schema?.oneOf ?? []).length > 0;
  }

  makeValid(properties: DataGeneratorProperties): TrackingValue<V>[] {
    const oneOf = properties.parameter.schema?.oneOf ?? [];

    const out: TrackingValue<V>[] = [];
    for (const pick of oneOf) {
      const forPick = makeValidValues<V>(
        {
          schema: resolveSchemaStrict(pick, properties.refs),
          name: 'oneOf',
          in: 'object',
          required: true,
        },
        properties.config,
        properties.depth + 1,
      );
      out.push(
        ...forPick.map((e) => {
          return {
            value: e.value,
            pathOfInterest: properties.parameter.name + '.' + e.pathOfInterest,
            reasonOfInterest: e.reasonOfInterest,
            series: Series.Valid,
          };
        }),
      );
    }
    return out;
  }

  makeInvalid(properties: DataGeneratorProperties): TrackingValue<V>[] {
    const oneOf = properties.parameter.schema?.oneOf ?? [];

    const out: TrackingValue<V>[] = [];
    for (const pick of oneOf) {
      const forPick = makeInvalidValues<V>(
        {
          schema: resolveSchemaStrict(pick, properties.refs),
          name: 'oneOf',
          in: 'object',
          required: true,
        },
        properties.config,
        properties.depth + 1,
      );
      out.push(
        ...forPick.map((e) => {
          return {
            value: e.value,
            pathOfInterest: properties.parameter.name + '.' + e.pathOfInterest,
            reasonOfInterest: e.reasonOfInterest,
            series: Series.Invalid,
          };
        }),
      );
    }
    return out;
  }
}
