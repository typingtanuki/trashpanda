import { TestSuites } from '../../../utils/configurator';
import type { TrackingValue } from '../../possible-values';
import { Series } from '../../series';

export function stringsSpecialFiles(
  parameterName: string,
  tests: TestSuites[],
): TrackingValue<string>[] {
  if (!tests.includes(TestSuites.side_injection)) {
    return [];
  }

  const windows = [
    '+++ATH0',
    'CON',
    'PRN',
    'AUX',
    'CLOCK$',
    'NUL',
    'A:',
    'ZZ:',
    'COM1',
    'LPT1',
    'LPT2',
    'LPT3',
    'COM2',
    'COM3',
    'COM4',
  ].map((value: string): TrackingValue<string> => {
    return {
      value,
      pathOfInterest: parameterName,
      reasonOfInterest: 'Windows Special Files',
      series: Series.ValidSpecial,
    };
  });
  const linux = ['.', '..', '?', '*', '.*', '/etc/passwd'].map(
    (value: string): TrackingValue<string> => {
      return {
        value,
        pathOfInterest: parameterName,
        reasonOfInterest: 'Linux Special Files',
        series: Series.ValidSpecial,
      };
    },
  );

  return [...windows, ...linux];
}
