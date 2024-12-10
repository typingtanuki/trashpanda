import { GeneratorConfiguration } from '../generator-configuration';
import { TrackingValue } from '../possible-values';
import { filterMinMaxLength, stringOfLength } from '../../utils/data-builder';

export function validStrings(
  parameterName: string,
  config: GeneratorConfiguration,
  minLength?: number,
  maxLength?: number,
): TrackingValue<string>[] {
  const basicStrings: TrackingValue<string>[] = [
    { value: 'test', pathOfInterest: parameterName, reasonOfInterest: 'Test' },
    { value: 'a', pathOfInterest: parameterName, reasonOfInterest: 'Short' },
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
  ];

  if (config.dbOversizeTest) {
    basicStrings.push(
      stringOfLength(parameterName, 129),
      stringOfLength(parameterName, 257),
      stringOfLength(parameterName, 513),
      stringOfLength(parameterName, 1025),
    );
  }
  if (config.canBeBlank) {
    basicStrings.push({
      value: ' ',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Blank',
    });
  }
  if (minLength && minLength > 1) {
    basicStrings.push(stringOfLength(parameterName, minLength));
  }
  if (maxLength && maxLength > 1) {
    basicStrings.push(stringOfLength(parameterName, maxLength));
  }

  return filterMinMaxLength(basicStrings, minLength, maxLength);
}
