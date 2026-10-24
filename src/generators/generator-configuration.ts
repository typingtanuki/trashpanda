import { match } from 'ts-pattern';

import type { References } from '../schema/references';
import type { TestSuites } from '../utils/configurator';

export enum ParameterLocation {
  Query = 'Query',
  Path = 'Path',
  Body = 'Body',
}

export function blankIsSpecial(parameterLocation: ParameterLocation): boolean {
  return match(parameterLocation)
    .with(ParameterLocation.Query, ParameterLocation.Path, () => true)
    .with(ParameterLocation.Body, () => false)
    .exhaustive();
}

export function coercesToString(parameterLocation: ParameterLocation): boolean {
  return match(parameterLocation)
    .with(ParameterLocation.Query, ParameterLocation.Path, () => true)
    .with(ParameterLocation.Body, () => false)
    .exhaustive();
}

export interface GeneratorConfiguration {
  parameterLocation: ParameterLocation;
  refs: References;
  suites: TestSuites[];
}
