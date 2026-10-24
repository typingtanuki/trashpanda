import type { TrackingValue } from '../../possible-values';
import { Series } from '../../series';

export function stringsSqlInjection(
  parameterName: string,
): TrackingValue<string>[] {
  return [
    '1;DROP TABLE users',
    "1'; DROP TABLE users-- 1",
    "' OR 1=1 -- 1",
    "' OR '1'='1",
    '"; EXEC sp_MSForEachTable "DROP TABLE ?"; --',
    '1"; DROP TABLE users-- 1',
    '" OR 1=1 -- 1',
    '" OR "1"="1',
    '"; EXEC sp_MSForEachTable "DROP TABLE ?"; --',
  ].map((value: string) => {
    return {
      value,
      pathOfInterest: parameterName,
      reasonOfInterest: 'SQL Injection',
      series: Series.ValidInjectionAttempt,
    };
  });
}
