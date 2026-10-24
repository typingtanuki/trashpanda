import { safeStringify } from '../../utils/safe-stringify';
import type { TrackingValue } from '../possible-values';
import { OPTIONAL_BLANK } from '../valid-generator';

export const MAX_PAYLOAD = 20_000_000;

export function filterPayloadSize<T>(
  values: TrackingValue<T>[],
): TrackingValue<T>[] {
  const out: TrackingValue<T>[] = [];
  for (const value of values) {
    if ((value.value as any) === OPTIONAL_BLANK) {
      continue;
    }
    try {
      const payload = safeStringify(value.value);
      if (payload.length < MAX_PAYLOAD) {
        out.push(value);
      }
    } catch {
      // Skip
    }
  }
  return out;
}
