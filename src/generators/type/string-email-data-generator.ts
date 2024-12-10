import { DataGenerator, DataGeneratorProperties } from '../data-generator';
import { TrackingValue } from '../possible-values';
import { TypeFormat, TypeType } from '../../schema/type-description';

export class StringEmailDataGenerator implements DataGenerator<string> {
  canHandle(properties: DataGeneratorProperties): boolean {
    const format = properties.parameter.schema?.format;
    return (
      properties.parameter.schema?.type === TypeType.String &&
      format === TypeFormat.Email
    );
  }

  makeValid(properties: DataGeneratorProperties): TrackingValue<string>[] {
    const parameterName = properties.parameter.name;
    return [
      {
        value: 'trash@panda.io',
        pathOfInterest: parameterName,
        reasonOfInterest: 'Basic email',
      },
      {
        value: 'trash+trashy@panda.io',
        pathOfInterest: parameterName,
        reasonOfInterest: 'Symbol in mail',
      },
      {
        value: 'longestemailavailable'.repeat(3) + '@panda.io',
        pathOfInterest: parameterName,
        reasonOfInterest: 'Maximum length',
      },
    ];
  }

  makeInvalid(properties: DataGeneratorProperties): TrackingValue<unknown>[] {
    const parameterName = properties.parameter.name;
    return [
      {
        value: 'not an email',
        pathOfInterest: parameterName,
        reasonOfInterest: 'Not email',
      },
      {
        value: 'a@a.a',
        pathOfInterest: parameterName,
        reasonOfInterest: 'Wrong TLD',
      },
      {
        value: 'longereremailavailable'.repeat(3) + '@panda.io',
        pathOfInterest: parameterName,
        reasonOfInterest: 'Too long',
      },
    ];
  }
}
