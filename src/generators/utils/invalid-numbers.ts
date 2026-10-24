import { TestSuites } from '../../utils/configurator';
import { unfilterMinMax, type WildType } from '../../utils/data-builder';
import type { GeneratorConfiguration } from '../generator-configuration';
import type { TrackingValue } from '../possible-values';
import { Series } from '../series';

export function invalidNumbers(
  parameterName: string,
  config: GeneratorConfiguration,
  isInteger: boolean,
  minimum: number | undefined,
  maximum: number | undefined,
): TrackingValue<WildType>[] {
  const integer: TrackingValue<WildType>[] = [
    {
      value: 123,
      pathOfInterest: parameterName,
      reasonOfInterest: 'Simple Number',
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
      value: 'a',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Letter a',
      series: Series.WrongType,
    },
    {
      value: Number.NaN,
      pathOfInterest: parameterName,
      reasonOfInterest: 'Not a number',
      series: Series.SpecialValue,
    },
    {
      value: Number.NEGATIVE_INFINITY,
      pathOfInterest: parameterName,
      reasonOfInterest: '-Infinity',
      series: Series.SpecialValue,
    },
    {
      value: Number.POSITIVE_INFINITY,
      pathOfInterest: parameterName,
      reasonOfInterest: '+Infinity',
      series: Series.SpecialValue,
    },
    {
      value: 'あ',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Hiragana',
      series: Series.WrongType,
    },
    {
      value: '１',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Double byte number',
      series: Series.InvalidCornerCase,
    },
    {
      value: '#',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Symbol',
      series: Series.WrongType,
    },
  ];

  if (config.suites.includes(TestSuites.large_payloads)) {
    integer.push(
      {
        value: Number.MAX_SAFE_INTEGER,
        pathOfInterest: parameterName,
        reasonOfInterest: 'MAX_SAFE_INTEGER',
        series: Series.ValidCornerCase,
      },
      {
        value: Number.MIN_SAFE_INTEGER,
        pathOfInterest: parameterName,
        reasonOfInterest: 'MIN_SAFE_INTEGER',
        series: Series.ValidCornerCase,
      },
    );
  }

  if (minimum !== undefined) {
    integer.push({
      value: minimum,
      pathOfInterest: parameterName,
      reasonOfInterest: 'Minimum',
      series: Series.ValidCornerCase,
    });
    integer.push({
      value: minimum - 1,
      pathOfInterest: parameterName,
      reasonOfInterest: 'Minimum',
      series: Series.InvalidCornerCase,
    });
  }
  if (maximum !== undefined) {
    integer.push({
      value: maximum + 1,
      pathOfInterest: parameterName,
      reasonOfInterest: 'Maximum',
      series: Series.InvalidCornerCase,
    });
  }

  if (!isInteger) {
    return unfilterMinMax(integer, minimum, maximum);
  }

  const basic: TrackingValue<WildType>[] = [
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
      reasonOfInterest: 'Simple float',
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
      reasonOfInterest: 'Float',
      series: Series.Valid,
    },
  ];

  if (config.suites.includes(TestSuites.large_payloads)) {
    integer.push(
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

  return unfilterMinMax(basic, minimum, maximum);
}
