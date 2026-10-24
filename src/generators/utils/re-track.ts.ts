import type { TrackingValue } from '../possible-values';

export function reTrack<T>(
  entries: TrackingValue<unknown>[],
): TrackingValue<T>[] {
  return entries as unknown as TrackingValue<T>[];
}
