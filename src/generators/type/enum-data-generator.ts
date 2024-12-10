import { DataGenerator, DataGeneratorProperties } from '../data-generator';
import { TrackingValue } from '../possible-values';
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
      });
    }
    return out;
  }

  makeInvalid(properties: DataGeneratorProperties): TrackingValue<unknown>[] {
    const parameterName = properties.parameter.name;

    const base: TrackingValue<unknown>[] = [
      { value: 12, pathOfInterest: parameterName, reasonOfInterest: '' },
      { value: 2, pathOfInterest: parameterName, reasonOfInterest: '' },
      { value: 'TEST', pathOfInterest: parameterName, reasonOfInterest: '' },
      {
        value: 'NOT_AN_ENUM',
        pathOfInterest: parameterName,
        reasonOfInterest: '',
      },
      { value: true, pathOfInterest: parameterName, reasonOfInterest: '' },
      { value: false, pathOfInterest: parameterName, reasonOfInterest: '' },
      { value: -12, pathOfInterest: parameterName, reasonOfInterest: '' },
      ...invalidStrings(parameterName, properties.config),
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
