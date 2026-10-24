import { TestSuites } from '../../utils/configurator';
import { filterMinMax } from '../../utils/data-builder';
import type { GeneratorConfiguration } from '../generator-configuration';
import type { TrackingValue } from '../possible-values';
import { Series } from '../series';

export function validNumbers(
  parameterName: string,
  config: GeneratorConfiguration,
  isInteger: boolean,
  minimum: number | undefined,
  maximum: number | undefined,
): TrackingValue<number>[] {
  const integer: TrackingValue<number>[] = [
    {
      value: 123,
      pathOfInterest: parameterName,
      reasonOfInterest: 'Integer',
      series: Series.Valid,
    },
    {
      value: 0,
      pathOfInterest: parameterName,
      reasonOfInterest: '0',
      series: Series.Valid,
    },
    {
      value: 1,
      pathOfInterest: parameterName,
      reasonOfInterest: '1',
      series: Series.Valid,
    },
    {
      value: -1,
      pathOfInterest: parameterName,
      reasonOfInterest: '-1',
      series: Series.Valid,
    },
    {
      value: -123,
      pathOfInterest: parameterName,
      reasonOfInterest: 'Negative integer',
      series: Series.Valid,
    },
  ];
  if (config.suites.includes(TestSuites.large_payloads)) {
    integer.push(
      {
        value: Number.MAX_SAFE_INTEGER,
        pathOfInterest: parameterName,
        reasonOfInterest: 'MAX_SAFE_INTEGER',
        series: Series.Valid,
      },
      {
        value: Number.MIN_SAFE_INTEGER,
        pathOfInterest: parameterName,
        reasonOfInterest: 'MIN_SAFE_INTEGER',
        series: Series.Valid,
      },
    );
  }

  if (minimum !== undefined) {
    integer.push({
      value: minimum,
      pathOfInterest: parameterName,
      reasonOfInterest: 'Minimum',
      series: Series.Valid,
    });
  }
  if (maximum !== undefined) {
    integer.push({
      value: maximum,
      pathOfInterest: parameterName,
      reasonOfInterest: 'Maximum',
      series: Series.Valid,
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
      series: Series.Valid,
    },
    {
      value: 0.123,
      pathOfInterest: parameterName,
      reasonOfInterest: 'Float',
      series: Series.Valid,
    },
    {
      value: -123.456,
      pathOfInterest: parameterName,
      reasonOfInterest: 'Negative Float',
      series: Series.Valid,
    },
    {
      value: -0.123,
      pathOfInterest: parameterName,
      reasonOfInterest: 'Negative Float',
      series: Series.Valid,
    },
    {
      value: 0.5,
      pathOfInterest: parameterName,
      reasonOfInterest: 'Easy float',
      series: Series.Valid,
    },
  ];

  if (config.suites.includes(TestSuites.large_payloads)) {
    others.push(
      {
        value: Number.MAX_VALUE,
        pathOfInterest: parameterName,
        reasonOfInterest: 'MAX_VALUE',
        series: Series.Valid,
      },
      {
        value: Number.MIN_VALUE,
        pathOfInterest: parameterName,
        reasonOfInterest: 'MIN_VALUE',
        series: Series.Valid,
      },
    );
  }

  return filterMinMax(others, minimum, maximum);
}
