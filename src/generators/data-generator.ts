import { GeneratorConfiguration } from './generator-configuration';
import { TrackingValue } from './possible-values';
import { ParameterDescription } from '../schema/parameter-description';
import { References } from '../schema/references';
import { TestSuites } from '../utils/configurator';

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
