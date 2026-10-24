import type { DataGenerator, DataGeneratorProperties } from '../data-generator';
import type { TrackingValue } from '../possible-values';
import { Series } from '../series';
import { invalidStrings } from '../utils/invalid-strings';

export class EnumDataGenerator<V> implements DataGenerator<V> {
  canHandle(properties: DataGeneratorProperties): boolean {
    return (properties.parameter.schema?.enum ?? []).length > 0;
  }

  makeValid(properties: DataGeneratorProperties): TrackingValue<V>[] {
    const enums: V[] = (properties.parameter.schema?.enum ?? []) as V[];
    const out: TrackingValue<V>[] = [];
    for (const value of enums) {
      out.push({
        value: value,
        reasonOfInterest: '',
        pathOfInterest: properties.parameter.name,
        series: Series.Valid,
      });
    }
    return out;
  }

  makeInvalid(properties: DataGeneratorProperties): TrackingValue<unknown>[] {
    const parameterName = properties.parameter.name;

    const base: TrackingValue<unknown>[] = [
      {
        value: 12,
        pathOfInterest: parameterName,
        reasonOfInterest: 'Number in enum',
        series: Series.NotAChoice,
      },
      {
        value: 2,
        pathOfInterest: parameterName,
        reasonOfInterest: 'Number in enum',
        series: Series.NotAChoice,
      },
      {
        value: 'TEST',
        pathOfInterest: parameterName,
        reasonOfInterest: 'Wrong string in enum',
        series: Series.NotAChoice,
      },
      {
        value: 'NOT_AN_ENUM',
        pathOfInterest: parameterName,
        reasonOfInterest: 'Wrong string in enum',
        series: Series.NotAChoice,
      },
      {
        value: true,
        pathOfInterest: parameterName,
        reasonOfInterest: 'Boolean in enum',
        series: Series.NotAChoice,
      },
      {
        value: false,
        pathOfInterest: parameterName,
        reasonOfInterest: 'Boolean in enum',
        series: Series.NotAChoice,
      },
      {
        value: -12,
        pathOfInterest: parameterName,
        reasonOfInterest: 'Number in enum',
        series: Series.NotAChoice,
      },
      ...invalidStrings(
        parameterName,
        properties.config,
        undefined,
        undefined,
        false,
        properties.suites,
      ),
    ];
    const enumValues = new Set(
      (properties.parameter.schema?.enum ?? []).map(String),
    );

    const out: TrackingValue<unknown>[] = [];
    for (const value of base) {
      if (!enumValues.has(String(value.value))) {
        out.push(value);
      }
    }
    return out;
  }
}
