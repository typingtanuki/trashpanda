import { TypeFormat, TypeType } from '../../schema/type-description';
import type { DataGenerator, DataGeneratorProperties } from '../data-generator';
import type { TrackingValue } from '../possible-values';
import { Series } from '../series';
import { invalidStrings } from '../utils/invalid-strings';

export class StringBase64DataGenerator implements DataGenerator<string> {
  canHandle(properties: DataGeneratorProperties): boolean {
    const format = properties.parameter.schema?.format;
    return (
      properties.parameter.schema?.type === TypeType.String &&
      format === TypeFormat.Base64
    );
  }

  makeValid(properties: DataGeneratorProperties): TrackingValue<string>[] {
    return [
      {
        value: btoa('test'),
        pathOfInterest: properties.parameter.name,
        reasonOfInterest: 'String as base64',
        series: Series.Valid,
      },
    ];
  }

  makeInvalid(properties: DataGeneratorProperties): TrackingValue<unknown>[] {
    const minLength = properties.parameter.schema?.minLength;
    const maxLength = properties.parameter.schema?.maxLength;

    return invalidStrings(
      properties.parameter.name,
      properties.config,
      minLength,
      maxLength,
      false,
      properties.suites,
    );
  }
}
