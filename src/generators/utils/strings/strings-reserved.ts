import type { TrackingValue } from '../../possible-values';
import { Series } from '../../series';

export function stringsReserved(
  parameterName: string,
): TrackingValue<string>[] {
  return [
    {
      value: 'undefined',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Special value',
      series: Series.ValidSpecial,
    },
    {
      value: 'undef',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Special value',
      series: Series.ValidSpecial,
    },
    {
      value: 'null',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Special value',
      series: Series.ValidSpecial,
    },
    {
      value: 'NULL',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Special value',
      series: Series.ValidSpecial,
    },
    {
      value: '(null)',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Special value',
      series: Series.ValidSpecial,
    },
    {
      value: 'nil',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Special value',
      series: Series.ValidSpecial,
    },
    {
      value: 'NIL',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Special value',
      series: Series.ValidSpecial,
    },
    {
      value: 'true',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Special value',
      series: Series.ValidSpecial,
    },
    {
      value: 'false',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Special value',
      series: Series.ValidSpecial,
    },
    {
      value: 'True',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Special value',
      series: Series.ValidSpecial,
    },
    {
      value: 'False',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Special value',
      series: Series.ValidSpecial,
    },
    {
      value: 'TRUE',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Special value',
      series: Series.ValidSpecial,
    },
    {
      value: 'FALSE',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Special value',
      series: Series.ValidSpecial,
    },
    {
      value: 'None',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Special value',
      series: Series.ValidSpecial,
    },
    {
      value: 'hasOwnProperty',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Javascript injection',
      series: Series.ValidSpecial,
    },
    {
      value: 'then',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Function injection',
      series: Series.ValidSpecial,
    },
  ];
}
