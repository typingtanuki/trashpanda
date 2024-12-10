import { filterMinMax } from '../../utils/data-builder';
import { TrackingValue } from '../possible-values';
import { GeneratorConfiguration } from '../generator-configuration';

export function validNumbers(
  parameterName: string,
  config: GeneratorConfiguration,
  isInteger: boolean,
  minimum: number | undefined,
  maximum: number | undefined,
): TrackingValue<number>[] {
  const integer: TrackingValue<number>[] = [
    { value: 123, pathOfInterest: parameterName, reasonOfInterest: 'Integer' },
    { value: 0, pathOfInterest: parameterName, reasonOfInterest: '0' },
    { value: 1, pathOfInterest: parameterName, reasonOfInterest: '1' },
    { value: -1, pathOfInterest: parameterName, reasonOfInterest: '-1' },
    {
      value: -123,
      pathOfInterest: parameterName,
      reasonOfInterest: 'Negative integer',
    },
  ];
  if (config.dbOversizeTest) {
    integer.push(
      {
        value: Number.MAX_SAFE_INTEGER,
        pathOfInterest: parameterName,
        reasonOfInterest: 'MAX_SAFE_INTEGER',
      },
      {
        value: Number.MIN_SAFE_INTEGER,
        pathOfInterest: parameterName,
        reasonOfInterest: 'MIN_SAFE_INTEGER',
      },
    );
  }

  if (minimum !== undefined) {
    integer.push({
      value: minimum,
      pathOfInterest: parameterName,
      reasonOfInterest: 'Minimum',
    });
  }
  if (maximum !== undefined) {
    integer.push({
      value: maximum,
      pathOfInterest: parameterName,
      reasonOfInterest: 'Maximum',
    });
  }

  if (isInteger) {
    return filterMinMax(integer, minimum, maximum);
  }

  const others: TrackingValue<number>[] = [
    ...integer,
    {
      value: 123.456,
      pathOfInterest: parameterName,
      reasonOfInterest: 'Float',
    },
    { value: 0.123, pathOfInterest: parameterName, reasonOfInterest: 'Float' },
    {
      value: -123.456,
      pathOfInterest: parameterName,
      reasonOfInterest: 'Negative Float',
    },
    {
      value: -0.123,
      pathOfInterest: parameterName,
      reasonOfInterest: 'Negative Float',
    },
    {
      value: 0.5,
      pathOfInterest: parameterName,
      reasonOfInterest: 'Easy float',
    },
  ];

  if (config.dbOversizeTest) {
    others.push(
      {
        value: Number.MAX_VALUE,
        pathOfInterest: parameterName,
        reasonOfInterest: 'MAX_VALUE',
      },
      {
        value: Number.MIN_VALUE,
        pathOfInterest: parameterName,
        reasonOfInterest: 'MIN_VALUE',
      },
    );
  }

  return filterMinMax(others, minimum, maximum);
}
