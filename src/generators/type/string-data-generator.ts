import { randomUUID } from 'node:crypto';

import { TypeType } from '../../schema/type-description';
import { CliManager } from '../../utils/cli-manager';
import { WildType } from '../../utils/data-builder';
import { DataGenerator, DataGeneratorProperties } from '../data-generator';
import { TrackingValue } from '../possible-values';
import { Series } from '../series';
import { invalidStrings } from '../utils/invalid-strings';
import { validStrings } from '../utils/valid-strings';

export class StringDataGenerator implements DataGenerator<string> {
  canHandle(properties: DataGeneratorProperties): boolean {
    return properties.parameter.schema?.type === TypeType.String;
  }

  makeValid(properties: DataGeneratorProperties): TrackingValue<string>[] {
    const format = properties.parameter.schema?.format;
    const minLength = properties.parameter.schema?.minLength;
    const maxLength = properties.parameter.schema?.maxLength;

    const trimmed = format === 'trimmed-string';

    if (format && format !== 'trimmed-string') {
      CliManager.log(`Unknown string format: ${format}`);
      return validStrings(
        properties.parameter.name,
        properties.config,
        minLength,
        minLength,
        false,
        properties.suites,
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
          series: Series.Valid,
        },
        {
          value: 'test-id',
          reasonOfInterest: '',
          pathOfInterest: properties.parameter.name,
          series: Series.Valid,
        },
        ...validStrings(
          properties.parameter.name,
          properties.config,
          minLength,
          maxLength,
          trimmed,
          properties.suites,
        ),
      ];
    }
    return validStrings(
      properties.parameter.name,
      properties.config,
      minLength,
      maxLength,
      trimmed,
      properties.suites,
    );
  }

  makeInvalid(properties: DataGeneratorProperties): TrackingValue<WildType>[] {
    const format = properties.parameter.schema?.format;
    const minLength = properties.parameter.schema?.minLength;
    const maxLength = properties.parameter.schema?.maxLength;

    const trimmed = format === 'trimmed-string';

    if (format && format !== 'trimmed-string') {
      CliManager.log(`Unknown string format: ${format}`);
      return invalidStrings(
        properties.parameter.name,
        properties.config,
        minLength,
        maxLength,
        false,
        properties.suites,
      );
    }
    return invalidStrings(
      properties.parameter.name,
      properties.config,
      minLength,
      maxLength,
      trimmed,
      properties.suites,
    );
  }
}
