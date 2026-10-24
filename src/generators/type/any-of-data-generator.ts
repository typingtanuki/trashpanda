import type { DataGenerator, DataGeneratorProperties } from '../data-generator';
import { makeInvalidValues } from '../invalid-generator';
import type { TrackingValue } from '../possible-values';
import { makeValidValues } from '../valid-generator';
import { mergeTypes } from './all-of-data-generator';

/**
 * Type matches one or more of the specified types at the same time
 */
export class AnyOfDataGenerator<V> implements DataGenerator<V> {
  canHandle(properties: DataGeneratorProperties): boolean {
    return (properties.parameter.schema?.anyOf ?? []).length > 0;
  }

  makeValid(properties: DataGeneratorProperties): TrackingValue<V>[] {
    const anyOf = properties.parameter.schema?.anyOf ?? [];

    const combinations = getAllCombinations(anyOf);
    const out: TrackingValue<V>[] = [];
    for (const combination of combinations) {
      const forPick = makeValidValues<V>(
        {
          schema: mergeTypes(combination, properties.refs),
          name: 'anyOf',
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

  makeInvalid(properties: DataGeneratorProperties): TrackingValue<V>[] {
    const anyOf = properties.parameter.schema?.anyOf ?? [];
    const combinations = getAllCombinations(anyOf);

    const out: TrackingValue<V>[] = [];
    for (const combination of combinations) {
      const forPick = makeInvalidValues<V>(
        {
          schema: mergeTypes(combination, properties.refs),
          name: 'anyOf',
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

function getAllCombinations<T>(array: T[]): T[][] {
  const result: T[][] = [];

  function generateCombination(start: number, currentCombo: T[]) {
    // iterate through the array from the start index
    for (let i = start; i < array.length; i++) {
      // include the current element and create a new combination
      const newCombo = [...currentCombo, array[i]];
      result.push(newCombo); // add the new combination to the result
      generateCombination(i + 1, newCombo); // generate combinations starting from the next index
    }
  }

  generateCombination(0, []);
  return result;
}
