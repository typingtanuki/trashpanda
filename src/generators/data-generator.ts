import type { GeneratorConfiguration } from './generator-configuration';
import type { TrackingValue } from './possible-values';
import type { ParameterDescription } from '../schema/parameter-description';
import type { References } from '../schema/references';
import type { TestSuites } from '../utils/configurator';

export interface DataGeneratorProperties {
  parameter: ParameterDescription;
  config: GeneratorConfiguration;
  refs: References;
  depth: number;
  suites: TestSuites[];
}

export interface DataGenerator<T> {
  canHandle(properties: DataGeneratorProperties): boolean;

  makeValid(properties: DataGeneratorProperties): TrackingValue<T>[];

  makeInvalid(properties: DataGeneratorProperties): TrackingValue<unknown>[];
}
