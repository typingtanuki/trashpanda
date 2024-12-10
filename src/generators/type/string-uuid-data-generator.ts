import { DataGenerator, DataGeneratorProperties } from '../data-generator';
import { randomUUID } from 'node:crypto';
import { TrackingValue } from '../possible-values';
import { TypeFormat, TypeType } from '../../schema/type-description';

export class StringUuidDataGenerator implements DataGenerator<string> {
  canHandle(properties: DataGeneratorProperties): boolean {
    const format = properties.parameter.schema?.format;
    return (
      properties.parameter.schema?.type === TypeType.String &&
      format === TypeFormat.Uuid
    );
  }

  makeValid(properties: DataGeneratorProperties): TrackingValue<string>[] {
    return [
      {
        value: randomUUID(),
        pathOfInterest: properties.parameter.name,
        reasonOfInterest: 'UUID v4',
      },
    ];
  }

  makeInvalid(properties: DataGeneratorProperties): TrackingValue<unknown>[] {
    if (properties.config.flattensToString) {
      return [];
    }
    return [
      {
        value: true,
        pathOfInterest: properties.parameter.name,
        reasonOfInterest: 'Boolean',
      },
      {
        value: -1,
        pathOfInterest: properties.parameter.name,
        reasonOfInterest: 'Negative number',
      },
    ];
  }
}
