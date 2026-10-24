import type { TrackingValue } from '../possible-values';
import { OPTIONAL_BLANK } from '../valid-generator';

export function buildObject<T>(
  choices: Record<string, TrackingValue<unknown>[]>,
  index: number,
): T {
  const out: Record<string, unknown> = {};
  for (const [key, values] of Object.entries(choices)) {
    const value = values[index % values.length]?.value;
    if (value === OPTIONAL_BLANK) {
      continue;
    }
    out[key] = value;
  }
  return out as T;
}
