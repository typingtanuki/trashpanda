import { TrackingValue } from '../possible-values';

export const MAX_PAYLOAD = 20_000_000;

export function filterPayloadSize<T>(
  values: TrackingValue<T>[],
): TrackingValue<T>[] {
  const out: TrackingValue<T>[] = [];
  for (const value of values) {
    if ((value.value as any) === null) {
      continue;
    }
    try {
      const payload = JSON.stringify(value.value);
      if (payload.length < MAX_PAYLOAD) {
        out.push(value);
      }
    } catch {
      // Skip
    }
  }
  return out;
}
