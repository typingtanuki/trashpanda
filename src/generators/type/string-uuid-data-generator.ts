import { randomUUID } from 'node:crypto';

import { TypeFormat, TypeType } from '../../schema/type-description';
import type { DataGenerator, DataGeneratorProperties } from '../data-generator';
import { coercesToString } from '../generator-configuration';
import type { TrackingValue } from '../possible-values';
import { Series } from '../series';
import { invalidStrings } from '../utils/invalid-strings';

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
        series: Series.Valid,
      },
    ];
  }

  makeInvalid(properties: DataGeneratorProperties): TrackingValue<unknown>[] {
    const values: TrackingValue<unknown>[] = invalidStrings(
      properties.parameter.name,
      properties.config,
      properties.parameter.schema?.minLength,
      properties.parameter.schema?.maxLength,
      false,
      properties.suites,
    );

    values.push({
      value: 'test',
      pathOfInterest: properties.parameter.name,
      reasonOfInterest: 'String but not in UUID format',
      series: Series.InvalidFormat,
    });

    if (!coercesToString(properties.config.parameterLocation)) {
      values.push({
        value: true,
        pathOfInterest: properties.parameter.name,
        reasonOfInterest: 'Boolean',
        series: Series.InvalidFormat,
      });
      values.push({
        value: -1,
        pathOfInterest: properties.parameter.name,
        reasonOfInterest: 'Negative number',
        series: Series.InvalidFormat,
      });
    }

    return values;
  }
}
