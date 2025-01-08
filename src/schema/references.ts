import SwaggerParser from '@apidevtools/swagger-parser';

import { ReferenceDescription } from './reference-description';
import { TypeDescription } from './type-description';

export class References {
  constructor(private readonly value: SwaggerParser.$Refs) {}

  get(type: string): TypeDescription | ReferenceDescription {
    return this.value.get(type) as TypeDescription;
  }
}
