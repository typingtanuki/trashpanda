import type { Series } from './series';
import type { ParameterDescription } from '../schema/parameter-description';

export interface TrackingValue<T> {
  pathOfInterest: string;
  reasonOfInterest: string;
  series: Series | string;
  value: T;
}

export interface PossibleValues<T> {
  parameter: ParameterDescription;
  values: TrackingValue<T>[];
}

export function computeMaxVariations(
  ...variations: PossibleValues<unknown>[][]
): number {
  let maxVariations = 0;
  for (const variation of variations) {
    for (const param of variation) {
      maxVariations = Math.max(maxVariations, param.values.length);
    }
  }
  return maxVariations;
}
