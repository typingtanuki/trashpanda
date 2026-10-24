import { TypeType } from '../../schema/type-description';
import type { DataGenerator, DataGeneratorProperties } from '../data-generator';
import type { TrackingValue } from '../possible-values';
import { Series } from '../series';

export class BooleanDataGenerator implements DataGenerator<boolean> {
  canHandle(properties: DataGeneratorProperties): boolean {
    return properties.parameter.schema?.type === TypeType.Boolean;
  }

  makeValid(properties: DataGeneratorProperties): TrackingValue<boolean>[] {
    return [
      {
        value: true,
        pathOfInterest: properties.parameter.name,
        reasonOfInterest: 'boolean true',
        series: Series.Valid,
      },
      {
        value: false,
        pathOfInterest: properties.parameter.name,
        reasonOfInterest: 'boolean false',
        series: Series.Valid,
      },
    ];
  }

  makeInvalid(properties: DataGeneratorProperties): TrackingValue<unknown>[] {
    return [
      {
        value: '',
        pathOfInterest: properties.parameter.name,
        reasonOfInterest: 'blank in boolean',
        series: Series.ValidCoerce,
      },
      {
        value: 'a',
        pathOfInterest: properties.parameter.name,
        reasonOfInterest: 'character "a" in boolean',
        series: Series.WrongType,
      },
      {
        value: 1,
        pathOfInterest: properties.parameter.name,
        reasonOfInterest: 'number "1" in boolean',
        series: Series.ValidCoerce,
      },
      {
        value: '1',
        pathOfInterest: properties.parameter.name,
        reasonOfInterest: 'character "1" in boolean',
        series: Series.ValidCoerce,
      },
      {
        value: 0,
        pathOfInterest: properties.parameter.name,
        reasonOfInterest: 'number "0" in boolean',
        series: Series.ValidCoerce,
      },
      {
        value: '0',
        pathOfInterest: properties.parameter.name,
        reasonOfInterest: 'character "0" in boolean',
        series: Series.ValidCoerce,
      },
    ];
  }
}
