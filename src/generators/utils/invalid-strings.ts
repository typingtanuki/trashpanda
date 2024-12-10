import {
  stringOfLength,
  unfilterMinMaxLength,
  WildType,
} from '../../utils/data-builder';
import { TrackingValue } from '../possible-values';
import { GeneratorConfiguration } from '../generator-configuration';

export function invalidStrings(
  parameterName: string,
  settings: GeneratorConfiguration,
  minLength?: number,
  maxLength?: number,
): TrackingValue<WildType>[] {
  const basicStrings: TrackingValue<string>[] = [
    { value: 'test', pathOfInterest: parameterName, reasonOfInterest: 'Test' },
    { value: 'a', pathOfInterest: parameterName, reasonOfInterest: 'a' },
    {
      value: '0',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Number as string',
    },
    {
      value: 'あ',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Hiragana',
    },
    stringOfLength(parameterName, 10),
    stringOfLength(parameterName, 129),
    stringOfLength(parameterName, 257),
    stringOfLength(parameterName, 513),
    stringOfLength(parameterName, 1025),
  ];
  if (settings.canBeBlank) {
    basicStrings.push({
      value: '',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Blank',
    });
  }

  if (minLength && minLength > 1) {
    basicStrings.push(stringOfLength(parameterName, minLength - 1));
  }
  if (maxLength && maxLength > 1) {
    basicStrings.push(stringOfLength(parameterName, maxLength + 1));
  }
  const out: TrackingValue<WildType>[] = unfilterMinMaxLength(
    basicStrings,
    minLength,
    maxLength,
  );
  if (!settings.flattensToString) {
    out.push(
      {
        value: true,
        pathOfInterest: parameterName,
        reasonOfInterest: 'Boolean true',
      },
      {
        value: false,
        pathOfInterest: parameterName,
        reasonOfInterest: 'Boolean false',
      },
      { value: 1, pathOfInterest: parameterName, reasonOfInterest: 'Number 1' },
      {
        value: -1,
        pathOfInterest: parameterName,
        reasonOfInterest: 'Number -1',
      },
      {
        value: Number.MAX_SAFE_INTEGER,
        pathOfInterest: parameterName,
        reasonOfInterest: 'Number MAX_SAFE_INTEGER',
      },
    );
  }
  return out;
}
