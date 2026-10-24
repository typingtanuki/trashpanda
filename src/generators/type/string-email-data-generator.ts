import { TypeFormat, TypeType } from '../../schema/type-description';
import type { DataGenerator, DataGeneratorProperties } from '../data-generator';
import type { TrackingValue } from '../possible-values';
import { Series } from '../series';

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
        series: Series.Valid,
      },
      {
        value: 'trash+trashy@panda.io',
        pathOfInterest: parameterName,
        reasonOfInterest: 'Symbol in mail',
        series: Series.ValidSpecial,
      },
      {
        value: 'longestemailavailable'.repeat(3) + '@panda.io',
        pathOfInterest: parameterName,
        reasonOfInterest: 'Maximum length',
        series: Series.ValidCornerCase,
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
        series: Series.InvalidFormat,
      },
      {
        value: 'a@a.a',
        pathOfInterest: parameterName,
        reasonOfInterest: 'Wrong TLD',
        series: Series.InvalidFormat,
      },
      {
        value: 'longereremailavailable'.repeat(3) + '@panda.io',
        pathOfInterest: parameterName,
        reasonOfInterest: 'Too long',
        series: Series.InvalidCornerCase,
      },
    ];
  }
}
