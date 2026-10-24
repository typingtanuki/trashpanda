import type { ReferenceDescription } from '../schema/reference-description';
import type { References } from '../schema/references';
import type {
  TypeDescription,
  TypeFormat,
  TypeType,
} from '../schema/type-description';

export function isRef(
  toCheck: TypeDescription | ReferenceDescription,
): toCheck is ReferenceDescription {
  return Boolean((toCheck as ReferenceDescription)['$ref']);
}

export function resolveSchema(
  schema: TypeDescription | ReferenceDescription | undefined,
  refs: References,
): undefined | TypeDescription {
  if (schema === undefined) {
    return undefined;
  }

  return resolveSchemaStrict(schema, refs);
}

export function resolveSchemaStrict(
  schema: TypeDescription | ReferenceDescription,
  refs: References,
): TypeDescription {
  if (isRef(schema)) {
    return resolveSchemaStrict(refs.get(schema.$ref), refs);
  }
  const schemaType: TypeType | undefined = schema.type as TypeType;
  const schemaFormat: TypeFormat | undefined = schema.format as TypeFormat;

  return <TypeDescription>{
    type: schemaType,
    format: schemaFormat,
    ...schema,
  };
}
