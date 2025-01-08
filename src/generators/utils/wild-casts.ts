import { WildType } from '../../utils/data-builder';
import { TrackingValue } from '../possible-values';

export function wildCasts<T>(
  value: TrackingValue<WildType>[],
): TrackingValue<T>[] {
  return value as unknown as Array<TrackingValue<T>>;
}
