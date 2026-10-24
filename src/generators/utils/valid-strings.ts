import { filterMinMaxLength } from '../../utils/data-builder';
import type { GeneratorConfiguration } from '../generator-configuration';
import type { TrackingValue } from '../possible-values';
import { removeInvalidUrlStrings } from './invalid-strings';
import { allStrings } from './strings/all-strings';
import type { TestSuites } from '../../utils/configurator';

export const BLANK_CHARS_BASIC = [' ', '\t', '\n', '\r'];
export const BLANK_CHARS_ADVANCED = [
  '\u00A0',
  '\u1680',
  '\u180E',
  '\u2000',
  '\u2001',
  '\u2002',
  '\u2003',
  '\u2004',
  '\u2005',
  '\u2006',
  '\u2007',
  '\u2008',
  '\u2009',
  '\u200A',
  '\u200B',
  '\u200C',
  '\u200D',
  '\u202F',
  '\u205F',
  '\u2060',
  '\u2420',
  '\u2422',
  '\u2423',
  '\u2800',
  '\u3000',
  '\u3164',
  '\uFEFF',
];

export function validStrings(
  parameterName: string,
  config: GeneratorConfiguration,
  minLength: number | undefined,
  maxLength: number | undefined,
  trimmed: boolean,
  tests: TestSuites[],
): TrackingValue<string>[] {
  return removeInvalidUrlStrings(
    config.parameterLocation,
    filterMinMaxLength(
      allStrings(parameterName, minLength, maxLength, tests),
      minLength,
      maxLength,
      trimmed,
    ),
  );
}
