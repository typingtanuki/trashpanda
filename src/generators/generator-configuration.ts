import { References } from '../schema/references';

export interface GeneratorConfiguration {
  flattensToString: boolean;
  canBeBlank: boolean;
  dbOversizeTest: boolean;
  refs: References;
}
