import { DataGenerator, DataGeneratorProperties } from '../data-generator';
import {
  filterMinMaxLength,
  unfilterMinMaxLength,
} from '../../utils/data-builder';
import { TrackingValue } from '../possible-values';
import { TypeFormat, TypeType } from '../../schema/type-description';

export class StringPasswordDataGenerator implements DataGenerator<string> {
  canHandle(properties: DataGeneratorProperties): boolean {
    const format = properties.parameter.schema?.format;
    return (
      properties.parameter.schema?.type === TypeType.String &&
      format === TypeFormat.Password
    );
  }

  makeValid(properties: DataGeneratorProperties): TrackingValue<string>[] {
    const minLength = properties.parameter.schema?.minLength;
    const maxLength = properties.parameter.schema?.maxLength;

    return filterMinMaxLength(
      [
        {
          value: 'ABabcd1234$=!',
          pathOfInterest: properties.parameter.name,
          reasonOfInterest: '',
        },
      ],
      minLength,
      maxLength,
    );
  }

  makeInvalid(properties: DataGeneratorProperties): TrackingValue<unknown>[] {
    const minLength = properties.parameter.schema?.minLength;
    const maxLength = properties.parameter.schema?.maxLength;

    const parameterName = properties.parameter.name;
    return unfilterMinMaxLength(
      [
        {
          value: 12,
          pathOfInterest: parameterName,
          reasonOfInterest: 'Number',
        },
        {
          value: true,
          pathOfInterest: parameterName,
          reasonOfInterest: 'Boolean',
        },
        { value: '', pathOfInterest: parameterName, reasonOfInterest: 'Blank' },
      ],
      minLength,
      maxLength,
    );
  }
}
