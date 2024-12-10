import { DataGenerator, DataGeneratorProperties } from '../data-generator';
import { randomUUID } from 'node:crypto';
import { CliManager } from '../../utils/cli-manager';
import { TrackingValue } from '../possible-values';
import { WildType } from '../../utils/data-builder';
import { validStrings } from '../utils/valid-strings';
import { invalidStrings } from '../utils/invalid-strings';
import { TypeType } from '../../schema/type-description';

export class StringDataGenerator implements DataGenerator<string> {
  canHandle(properties: DataGeneratorProperties): boolean {
    return properties.parameter.schema?.type === TypeType.String;
  }

  makeValid(properties: DataGeneratorProperties): TrackingValue<string>[] {
    const format = properties.parameter.schema?.format;
    const minLength = properties.parameter.schema?.minLength;
    const maxLength = properties.parameter.schema?.maxLength;

    if (format) {
      CliManager.log(`Unknown string format: ${format}`);
      return validStrings(
        properties.parameter.name,
        properties.config,
        minLength,
        minLength,
      );
    }

    if (
      properties.parameter.name.toLowerCase().startsWith('id') ||
      properties.parameter.name.toLowerCase().endsWith('id')
    ) {
      return [
        {
          value: randomUUID(),
          reasonOfInterest: '',
          pathOfInterest: properties.parameter.name,
        },
        {
          value: 'test-id',
          reasonOfInterest: '',
          pathOfInterest: properties.parameter.name,
        },
        ...validStrings(
          properties.parameter.name,
          properties.config,
          minLength,
          maxLength,
        ),
      ];
    }
    return validStrings(
      properties.parameter.name,
      properties.config,
      minLength,
      maxLength,
    );
  }

  makeInvalid(properties: DataGeneratorProperties): TrackingValue<WildType>[] {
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
