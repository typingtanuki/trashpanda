import { TestSuites } from '../../../utils/configurator';
import type { TrackingValue } from '../../possible-values';
import { Series } from '../../series';

export function stringsInsultChecker(
  parameterName: string,
  tests: TestSuites[],
): TrackingValue<string>[] {
  if (!tests.includes(TestSuites.side_injection)) {
    return [];
  }
  return [
    'Scunthorpe General Hospital',
    'Penistone Community Church',
    'Lightwater Country Park',
    'Jimmy Clitheroe',
    'Horniman Museum',
    'shitake mushrooms',
    'RomansInSussex.co.uk',
    'http://www.cum.qc.ca/',
    'Craig Cockburn, Software Specialist',
    'Linda Callahan',
    'Dr. Herman I. Libshitz',
    'magna cum laude',
    'Super Bowl XXX',
    'medieval erection of parapets',
    'Arsenal canal',
    'Tyson Gay',
    'Dick Van Dyke',
  ].map((str: string): TrackingValue<string> => {
    return {
      value: str,
      pathOfInterest: parameterName,
      reasonOfInterest: 'Insult Checker',
      series: Series.ValidCornerCase,
    };
  });
}
