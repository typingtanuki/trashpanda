import { DataGenerator, DataGeneratorProperties } from '../data-generator';
import { CliManager } from '../../utils/cli-manager';
import { TrackingValue } from '../possible-values';
import { invalidStrings } from '../utils/invalid-strings';
import { TypeFormat, TypeType } from '../../schema/type-description';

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
        reasonOfInterest: '',
      },
    ];
  }

  makeInvalid(properties: DataGeneratorProperties): TrackingValue<unknown>[] {
    const format = properties.parameter.schema?.format;
    const minLength = properties.parameter.schema?.minLength;
    const maxLength = properties.parameter.schema?.maxLength;

    if (format) {
      CliManager.log(`Unknown string format: ${format}`);
      return invalidStrings(
        properties.parameter.name,
        properties.config,
        minLength,
        maxLength,
      );
    }
    return invalidStrings(
      properties.parameter.name,
      properties.config,
      minLength,
      maxLength,
    );
  }
}
