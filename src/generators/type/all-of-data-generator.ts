import { ReferenceDescription } from '../../schema/reference-description';
import { References } from '../../schema/references';
import {
  TypeDescription,
  TypeFormat,
  TypeType,
} from '../../schema/type-description';
import { resolveSchemaStrict } from '../../utils/swagger-utils';
import { DataGenerator, DataGeneratorProperties } from '../data-generator';
import { makeInvalidValues } from '../invalid-generator';
import { TrackingValue } from '../possible-values';
import { makeValidValues } from '../valid-generator';

/**
 * Type matches all of the specified types at the same time
 */
export class AllOfDataGenerator<V> implements DataGenerator<V> {
  canHandle(properties: DataGeneratorProperties): boolean {
    return (properties.parameter.schema?.allOf ?? []).length > 0;
  }

  makeValid(properties: DataGeneratorProperties): TrackingValue<V>[] {
    const allOf = properties.parameter.schema?.allOf ?? [];

    const out: TrackingValue<V>[] = [];
    const forPick = makeValidValues<V>(
      {
        schema: resolveSchemaStrict(
          mergeTypes(allOf, properties.refs),
          properties.refs,
        ),
        name: 'allOf',
        in: 'object',
        required: true,
      },
      properties.config,
      properties.depth + 1,
    );
    out.push(
      ...forPick.map((e) => {
        return {
          value: e.value,
          pathOfInterest: properties.parameter.name + '.' + e.pathOfInterest,
          reasonOfInterest: e.reasonOfInterest,
          series: e.series,
        };
      }),
    );
    return out;
  }

  makeInvalid(properties: DataGeneratorProperties): TrackingValue<V>[] {
    const allOf = properties.parameter.schema?.allOf ?? [];

    const out: TrackingValue<V>[] = [];
    for (const pick of allOf) {
      const forPick = makeInvalidValues<V>(
        {
          schema: resolveSchemaStrict(pick, properties.refs),
          name: 'allOf',
          in: 'object',
          required: true,
        },
        properties.config,
        properties.depth + 1,
      );
      out.push(
        ...forPick.map((e) => {
          return {
            value: e.value,
            pathOfInterest: properties.parameter.name + '.' + e.pathOfInterest,
            reasonOfInterest: e.reasonOfInterest,
            series: e.series,
          };
        }),
      );
    }
    return out;
  }
}

export function mergeTypes(
  types: Array<TypeDescription | ReferenceDescription>,
  refs: References,
): TypeDescription {
  const resolved: TypeDescription[] = types.map((t) =>
    resolveSchemaStrict(t, refs),
  );

  const type: TypeType | undefined = findValue('type', resolved);
  const format: TypeFormat | undefined = findValue('format', resolved);
  const items: TypeDescription | ReferenceDescription | undefined = findValue(
    'items',
    resolved,
  );
  const enums: unknown[] | undefined = findValue('enum', resolved);
  const minimum: number | undefined = findMinValue('minimum', resolved);
  const minLength: number | undefined = findMinValue('minLength', resolved);
  const minItems: number | undefined = findMinValue('minItems', resolved);
  const maximum: number | undefined = findMaxValue('maximum', resolved);
  const maxLength: number | undefined = findMaxValue('maxLength', resolved);
  const maxItems: number | undefined = findMaxValue('maxItems', resolved);

  const properties:
    | Record<string, TypeDescription | ReferenceDescription>
    | undefined = mergeKeys('properties', resolved);
  const content:
    | Record<string, TypeDescription | ReferenceDescription>
    | undefined = mergeKeys('content', resolved);

  return {
    type,
    format,
    items,
    enum: enums,
    minimum,
    minLength,
    minItems,
    maximum,
    maxLength,
    maxItems,
    properties,
    content,
  };
}

function findValue<T, U = T[keyof T]>(
  key: keyof T,
  entries: T[],
): U | undefined {
  let out: U | undefined = undefined;
  for (const entry of entries) {
    const found = entry[key] as U;
    if (out === undefined) {
      out = found;
      continue;
    }
    if (out !== found) {
      throw new Error(`Cannot merge different ${String(key)}`);
    }
  }
  return out;
}

function findMinValue<T>(key: keyof T, entries: T[]): number | undefined {
  let out: number | undefined = undefined;
  for (const entry of entries) {
    const found = entry[key] as number;
    if (out === undefined || out > found) {
      out = found;
    }
  }
  return out;
}

function findMaxValue<T>(key: keyof T, entries: T[]): number | undefined {
  let out: number | undefined = undefined;
  for (const entry of entries) {
    const found = entry[key] as number;
    if (out === undefined || out < found) {
      out = found;
    }
  }
  return out;
}

function mergeKeys<T>(
  key: keyof T,
  entries: T[],
): Record<string, T> | undefined {
  let out: Record<string, T> | undefined;
  for (const entry of entries) {
    const found = entry[key] as Record<string, T>;
    if (out === undefined) {
      out = structuredClone(found);
    }
    if (found) {
      mergeRecords(out, found);
    }
  }
  return out;
}

function mergeRecords<B>(a: Record<string, B>, b: Record<string, B>): void {
  for (const [key, value] of Object.entries(b)) {
    a[key] = structuredClone(value);
  }
}
