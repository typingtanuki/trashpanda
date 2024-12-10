import { TrackingValue } from '../possible-values';
import { WildType } from '../../utils/data-builder';

export function wildCasts<T>(
  value: TrackingValue<WildType>[],
): TrackingValue<T>[] {
  return value as unknown as Array<TrackingValue<T>>;
}
