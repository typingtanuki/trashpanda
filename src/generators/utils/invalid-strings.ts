import type { TestSuites } from '../../utils/configurator';
import { unfilterMinMaxLength, type WildType } from '../../utils/data-builder';
import {
  type GeneratorConfiguration,
  ParameterLocation,
} from '../generator-configuration';
import type { TrackingValue } from '../possible-values';
import { Series } from '../series';
import { allStrings } from './strings/all-strings';
import { BLANK_CHARS_BASIC } from './valid-strings';

export function invalidStrings(
  parameterName: string,
  config: GeneratorConfiguration,
  minLength: number | undefined,
  maxLength: number | undefined,
  trimmed: boolean,
  tests: TestSuites[],
): TrackingValue<WildType>[] {
  const outOfBound = unfilterMinMaxLength(
    allStrings(parameterName, minLength, maxLength, tests),
    minLength,
    maxLength,
    trimmed,
  );

  return removeInvalidUrlStrings(config.parameterLocation, [
    ...outOfBound,
    {
      value: true,
      pathOfInterest: parameterName,
      reasonOfInterest: 'Boolean true',
      series: Series.WrongType,
    },
    {
      value: false,
      pathOfInterest: parameterName,
      reasonOfInterest: 'Boolean false',
      series: Series.WrongType,
    },
    {
      value: 1,
      pathOfInterest: parameterName,
      reasonOfInterest: 'Number 1',
      series: Series.WrongType,
    },
    {
      value: -1,
      pathOfInterest: parameterName,
      reasonOfInterest: 'Number -1',
      series: Series.WrongType,
    },
    {
      value: Number.MAX_SAFE_INTEGER,
      pathOfInterest: parameterName,
      reasonOfInterest: 'Number MAX_SAFE_INTEGER',
      series: Series.WrongType,
    },
  ]);
}

export function removeInvalidUrlStrings<T>(
  parameterLocation: ParameterLocation,
  values: TrackingValue<T>[],
): TrackingValue<T>[] {
  const isUrl =
    parameterLocation === ParameterLocation.Query ||
    parameterLocation === ParameterLocation.Path;
  if (!isUrl) {
    return values;
  }

  const out: TrackingValue<T>[] = [];
  for (const value of values) {
    if (typeof value.value !== 'string') {
      continue;
    }

    const v: string = value.value;

    let hasInvalidCharacters = false;
    for (const c of [
      '#',
      '/',
      '\\',
      '%',
      '?',
      '&',
      '..',
      ...BLANK_CHARS_BASIC,
    ]) {
      hasInvalidCharacters = hasInvalidCharacters || v.includes(c);
      if (hasInvalidCharacters) {
        break;
      }
    }

    if (hasInvalidCharacters) {
      continue;
    }

    if (v.trim().length > 1) {
      out.push(value);
    }
  }
  return out;
}
