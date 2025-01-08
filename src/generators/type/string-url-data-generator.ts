import { TypeFormat, TypeType } from '../../schema/type-description';
import {
  filterMinMaxLength,
  unfilterMinMaxLength,
} from '../../utils/data-builder';
import { DataGenerator, DataGeneratorProperties } from '../data-generator';
import { TrackingValue } from '../possible-values';
import { Series } from '../series';

export class StringUrlDataGenerator implements DataGenerator<string> {
  canHandle(properties: DataGeneratorProperties): boolean {
    const format = properties.parameter.schema?.format;
    return (
      properties.parameter.schema?.type === TypeType.String &&
      format === TypeFormat.Url
    );
  }

  makeValid(properties: DataGeneratorProperties): TrackingValue<string>[] {
    const minLength = properties.parameter.schema?.minLength;
    const maxLength = properties.parameter.schema?.maxLength;

    const out: TrackingValue<string>[] = [];
    for (const protocol of ['http', 'https', 'ftp', 'ftps']) {
      for (const domain of [
        'localhost',
        'example.com',
        'www.example.com',
        'a.b.example.com',
        // eslint-disable-next-line sonarjs/no-hardcoded-ip
        '172.0.0.1',
        '[::12]',
      ]) {
        for (const port of [':123', ':1234', ':12345', '']) {
          for (const suffix of ['/somewhere', '/something?is=good', '']) {
            out.push({
              value: `${protocol}://${domain}${port}${suffix}`,
              pathOfInterest: properties.parameter.name,
              reasonOfInterest: '',
              series: Series.Valid,
            });
          }
        }
      }
    }
    return filterMinMaxLength(out, minLength, maxLength, true);
  }

  makeInvalid(properties: DataGeneratorProperties): TrackingValue<unknown>[] {
    const minLength = properties.parameter.schema?.minLength;
    const maxLength = properties.parameter.schema?.maxLength;

    const parameterName = properties.parameter.name;
    return unfilterMinMaxLength(
      [
        {
          value: 123,
          pathOfInterest: parameterName,
          reasonOfInterest: 'Number',
          series: Series.WrongType,
        },
        {
          value: 'bob',
          pathOfInterest: parameterName,
          reasonOfInterest: 'Maybe host',
          series: Series.InvalidFormat,
        },
        {
          value: false,
          pathOfInterest: parameterName,
          reasonOfInterest: 'Boolean',
          series: Series.WrongType,
        },
        {
          value: 'https://some space.com/something',
          pathOfInterest: parameterName,
          reasonOfInterest: 'Spaces',
          series: Series.InvalidFormat,
        },
        {
          value: 'https://www.example.com:123:123/something',
          pathOfInterest: parameterName,
          reasonOfInterest: 'Too many ports',
          series: Series.InvalidFormat,
        },
      ],
      minLength,
      maxLength,
      true,
    );
  }
}
