import { DataGenerator, DataGeneratorProperties } from '../data-generator';
import { makeValidValues } from '../valid-generator';
import { makeInvalidValues } from '../invalid-generator';
import { TrackingValue } from '../possible-values';
import { resolveSchemaStrict } from '../../utils/swagger-utils';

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
          };
        }),
      );
    }
    return out;
  }
}
