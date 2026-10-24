import type { TypeDescription } from './type-description';

export interface ParameterDescription {
  schema: TypeDescription;
  in: string;
  name: string;
  required?: boolean;
  style?: string;
  explode?: boolean;
}
