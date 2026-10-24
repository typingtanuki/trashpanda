import { TypeFormat, TypeType } from '../../schema/type-description';
import {
  filterMinMaxLength,
  unfilterMinMaxLength,
} from '../../utils/data-builder';
import type { DataGenerator, DataGeneratorProperties } from '../data-generator';
import type { TrackingValue } from '../possible-values';
import { Series } from '../series';

export class StringDateTimeDataGenerator implements DataGenerator<string> {
  canHandle(properties: DataGeneratorProperties): boolean {
    const format = properties.parameter.schema?.format;
    return (
      properties.parameter.schema?.type === TypeType.String &&
      format === TypeFormat.DateTime
    );
  }

  makeValid(properties: DataGeneratorProperties): TrackingValue<string>[] {
    const minLength = properties.parameter.schema?.minLength;
    const maxLength = properties.parameter.schema?.maxLength;

    return filterMinMaxLength(
      [
        {
          value: '2024-11-13T12:41:29.014Z',
          pathOfInterest: properties.parameter.name,
          reasonOfInterest: '',
          series: Series.Valid,
        },
      ],
      minLength,
      maxLength,
      false,
    );
  }

  makeInvalid(properties: DataGeneratorProperties): TrackingValue<unknown>[] {
    const minLength = properties.parameter.schema?.minLength;
    const maxLength = properties.parameter.schema?.maxLength;

    return unfilterMinMaxLength(
      [
        {
          value: 'not a date',
          pathOfInterest: properties.parameter.name,
          reasonOfInterest: 'String',
          series: Series.InvalidFormat,
        },
        {
          value: true,
          pathOfInterest: properties.parameter.name,
          reasonOfInterest: 'Boolean in date',
          series: Series.WrongType,
        },
        {
          value: 1,
          pathOfInterest: properties.parameter.name,
          reasonOfInterest: 'Int in date',
          series: Series.WrongType,
        },
        {
          value: '1',
          pathOfInterest: properties.parameter.name,
          reasonOfInterest: 'Int as string in date',
          series: Series.InvalidFormat,
        },
      ],
      minLength,
      maxLength,
      false,
    );
  }
}
