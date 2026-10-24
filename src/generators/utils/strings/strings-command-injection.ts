import { TestSuites } from '../../../utils/configurator';
import type { TrackingValue } from '../../possible-values';
import { Series } from '../../series';

export function stringsCommandInjection(
  parameterName: string,
  tests: TestSuites[],
): TrackingValue<string>[] {
  if (!tests.includes(TestSuites.side_injection)) {
    return [];
  }
  return [
    '/dev/null; touch /tmp/blns.fail ; echo',
    '`touch /tmp/blns.fail`',
    '$(touch /tmp/blns.fail)',
    '@{[system "touch /tmp/blns.fail"]}',
    'eval("puts \'hello world\'")',
    'System("ls -al /")',
    '`ls -al /`',
    'Kernel.exec("ls -al /")',
    'Kernel.exit(1)',
    "%x('ls -al /')",
  ].map((str: string): TrackingValue<string> => {
    return {
      value: str,
      pathOfInterest: parameterName,
      reasonOfInterest: 'Command Injection',
      series: Series.ValidInjectionAttempt,
    };
  });
}
