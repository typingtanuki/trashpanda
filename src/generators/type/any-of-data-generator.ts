import { DataGenerator, DataGeneratorProperties } from '../data-generator';
import { makeValidValues } from '../valid-generator';
import { makeInvalidValues } from '../invalid-generator';
import { TrackingValue } from '../possible-values';
import { resolveSchemaStrict } from '../../utils/swagger-utils';

export class AnyOfDataGenerator<V> implements DataGenerator<V> {
  canHandle(properties: DataGeneratorProperties): boolean {
    return (properties.parameter.schema?.anyOf ?? []).length > 0;
  }

  makeValid(properties: DataGeneratorProperties): TrackingValue<V>[] {
    const anyOf = properties.parameter.schema?.anyOf ?? [];

    const out: TrackingValue<V>[] = [];
    for (const pick of anyOf) {
      const forPick = makeValidValues<V>(
        {
          schema: resolveSchemaStrict(pick, properties.refs),
          name: 'anyOf',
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
    const anyOf = properties.parameter.schema?.anyOf ?? [];

    const out: TrackingValue<V>[] = [];
    for (const pick of anyOf) {
      const forPick = makeInvalidValues<V>(
        {
          schema: resolveSchemaStrict(pick, properties.refs),
          name: 'anyOf',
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
