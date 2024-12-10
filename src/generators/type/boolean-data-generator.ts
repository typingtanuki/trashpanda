import { DataGenerator, DataGeneratorProperties } from '../data-generator';
import { TrackingValue } from '../possible-values';
import { TypeType } from '../../schema/type-description';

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
      },
      {
        value: false,
        pathOfInterest: properties.parameter.name,
        reasonOfInterest: 'boolean false',
      },
    ];
  }

  makeInvalid(properties: DataGeneratorProperties): TrackingValue<unknown>[] {
    return [
      {
        value: 'a',
        pathOfInterest: properties.parameter.name,
        reasonOfInterest: 'character "a" in boolean',
      },
      {
        value: '1',
        pathOfInterest: properties.parameter.name,
        reasonOfInterest: 'number "1" in boolean',
      },
      {
        value: '0',
        pathOfInterest: properties.parameter.name,
        reasonOfInterest: 'character "0" in boolean',
      },
    ];
  }
}
