import { TrackingValue } from '../generators/possible-values';

export type WildType = number | string | boolean;

export function unfilterMinMax(
  values: TrackingValue<WildType>[],
  minimum: number | undefined,
  maximum: number | undefined,
): TrackingValue<WildType>[] {
  const out: TrackingValue<WildType>[] = [];
  for (const value of values) {
    if (typeof value.value === 'string') {
      out.push(value);
      continue;
    }
    if (typeof value.value === 'boolean') {
      out.push(value);
      continue;
    }
    if (minimum !== undefined && value.value >= minimum) {
      continue;
    }
    if (maximum !== undefined && value.value < maximum) {
      continue;
    }

    out.push(value);
  }
  return out;
}

export function unfilterMinMaxLength(
  values: TrackingValue<WildType>[],
  minimum: number | undefined,
  maximum: number | undefined,
): TrackingValue<WildType>[] {
  const out: TrackingValue<WildType>[] = [];
  for (const value of values) {
    if (typeof value.value === 'number') {
      out.push(value);
      continue;
    }
    if (typeof value.value === 'boolean') {
      out.push(value);
      continue;
    }

    if (minimum !== undefined && value.value.length >= minimum) {
      continue;
    }
    if (maximum !== undefined && value.value.length < maximum) {
      continue;
    }
    if (minimum === undefined && maximum === undefined) {
      continue;
    }

    out.push(value);
  }
  return out;
}

export function filterMinMax(
  values: TrackingValue<number>[],
  minimum: number | undefined,
  maximum: number | undefined,
): TrackingValue<number>[] {
  const out: TrackingValue<number>[] = [];
  for (const value of values) {
    if (minimum !== undefined && value.value < minimum) {
      continue;
    }
    if (maximum !== undefined && value.value > maximum) {
      continue;
    }

    out.push(value);
  }
  return out;
}

export function filterMinMaxLength<T extends { length: number }>(
  values: TrackingValue<T>[],
  minimum: number | undefined,
  maximum: number | undefined,
): TrackingValue<T>[] {
  const out: TrackingValue<T>[] = [];
  for (const value of values) {
    if (minimum !== undefined && value.value.length < minimum) {
      continue;
    }
    if (maximum !== undefined && value.value.length > maximum) {
      continue;
    }

    out.push(value);
  }
  return out;
}

/**
 * Generate a string of given length, the string will contain the length inside
 */
export function stringOfLength(
  parameterName: string,
  length: number,
): TrackingValue<string> {
  return {
    value: `s${length}g`.repeat(length).slice(0, length),
    pathOfInterest: parameterName,
    reasonOfInterest: `length ${length}`,
  };
}
