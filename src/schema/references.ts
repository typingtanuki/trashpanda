import type { ReferenceDescription } from './reference-description';
import type { TypeDescription } from './type-description';

export class References {
  constructor(private readonly value: { get(type: string): unknown }) {}

  get(type: string): TypeDescription | ReferenceDescription {
    return this.value.get(type) as TypeDescription;
  }
}
