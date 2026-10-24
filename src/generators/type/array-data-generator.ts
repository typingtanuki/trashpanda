import { TypeType } from '../../schema/type-description';
import { pickOne, shuffle } from '../../utils/list';
import { resolveSchema } from '../../utils/swagger-utils';
import type { DataGenerator, DataGeneratorProperties } from '../data-generator';
import { makeInvalidValues } from '../invalid-generator';
import type { TrackingValue } from '../possible-values';
import { Series } from '../series';
import { filterPayloadSize } from '../utils/filter-payload-size';
import { makeValidValues, OPTIONAL_BLANK } from '../valid-generator';

export class ArrayDataGenerator<V> implements DataGenerator<V[]> {
  canHandle(properties: DataGeneratorProperties): boolean {
    if (properties.parameter.schema?.type === TypeType.Array) {
      return true;
    }
    return Boolean(properties.parameter.schema?.items);
  }

  makeValid(properties: DataGeneratorProperties): TrackingValue<V[]>[] {
    const possible: TrackingValue<V>[] = [];
    const itemType = resolveSchema(
      properties.parameter.schema?.items,
      properties.refs,
    );
    if (!itemType) {
      throw new Error(
        `Array type ${properties.parameter.name} has no item type`,
      );
    }
    const minLength = properties.parameter.schema?.minItems ?? 0;
    const maxLength = properties.parameter.schema?.maxItems ?? 999;

    for (const value of makeValidValues<V>(
      {
        schema: itemType,
        name: 'item',
        in: 'array',
        required: false,
      },
      properties.config,
      properties.depth + 1,
    )) {
      if (!notExists(value.value)) {
        possible.push(value);
      }
    }

    if (possible.length === 0) {
      return [];
    }

    const out: TrackingValue<V[]>[] = [];

    const current: TrackingValue<V[]> = {
      value: [],
      reasonOfInterest: '',
      pathOfInterest: properties.parameter.name,
      series: Series.Valid,
    };
    let i = 0;

    // Add min length array
    while (i < minLength) {
      i++;
      current.value.push(pickOne(possible).value);
    }
    out.push({
      value: [...current.value],
      reasonOfInterest: 'Minimum size',
      pathOfInterest: properties.parameter.name,
      series: Series.ArrayBounds,
    });

    // Add arrays every 10 items until max length
    while (i < maxLength - 1) {
      i++;
      current.value.push(pickOne(possible).value);
      if (i % 10 === 0) {
        out.push({
          value: [...current.value],
          reasonOfInterest: 'Acceptable size',
          pathOfInterest: properties.parameter.name,
          series: Series.Valid,
        });
      }
    }

    // Add max length array
    out.push({
      value: [...current.value],
      reasonOfInterest: 'Maximum size',
      pathOfInterest: properties.parameter.name,
      series: Series.ArrayBounds,
    });

    return filterPayloadSize(out);
  }

  makeInvalid(properties: DataGeneratorProperties): TrackingValue<V[]>[] {
    const possibleGood: TrackingValue<V>[] = [];
    const possibleBad: TrackingValue<V>[] = [];
    const itemType = resolveSchema(
      properties.parameter.schema?.items,
      properties.refs,
    );
    if (!itemType) {
      throw new Error(
        `Array type ${properties.parameter.name} has no item type`,
      );
    }
    const minLength = properties.parameter.schema?.minItems ?? 0;
    const maxLength = properties.parameter.schema?.maxItems;

    for (const value of makeValidValues<V>(
      {
        schema: itemType,
        name: 'item',
        in: 'array',
        required: false,
      },
      properties.config,
      properties.depth + 1,
    )) {
      if (!notExists(value.value)) {
        possibleGood.push(value);
      }
    }

    for (const value of makeInvalidValues<V>(
      {
        schema: itemType,
        name: 'item',
        in: 'array',
        required: false,
      },
      properties.config,
      properties.depth + 1,
    )) {
      if (!notExists(value.value)) {
        possibleBad.push(value);
      }
    }

    const out: TrackingValue<V[]>[] = mergeData(
      this.makeInvalidBySize(
        properties.parameter.name,
        minLength,
        maxLength,
        possibleGood,
      ),
      this.makeInvalidByContent(
        properties.parameter.name,
        minLength,
        maxLength,
        possibleGood,
        possibleBad,
      ),
    );
    return filterPayloadSize(out);
  }

  makeInvalidBySize(
    parameterName: string,
    minLength: number,
    maxLength: number | undefined,
    possibleGood: TrackingValue<V>[],
  ): TrackingValue<V[]>[] {
    if (possibleGood.length === 0) {
      // CHECK: Check when this happens
      return [];
    }

    const out: TrackingValue<V[]>[] = [];

    const current: TrackingValue<V[]> = {
      value: [],
      reasonOfInterest: 'Invalid size',
      pathOfInterest: parameterName,
      series: Series.ArrayBounds,
    };
    let i = 0;

    // Add just under min length
    if (minLength > 0) {
      while (i < minLength - 1) {
        i++;
        const picked = pickOne(possibleGood);
        if (!picked) {
          continue;
        }
        current.value.push(picked.value);
      }
      out.push({
        value: [...current.value],
        reasonOfInterest: 'Array too small by 1',
        pathOfInterest: parameterName,
        series: Series.ArrayBounds,
      });
    }

    // Add just over max length
    if (maxLength !== undefined) {
      while (i < maxLength + 1) {
        i++;
        const picked = pickOne(possibleGood);
        if (!picked) {
          continue;
        }
        current.value.push(picked.value);
      }
      out.push({
        value: [...current.value],
        reasonOfInterest: 'Array too big by 1',
        pathOfInterest: parameterName,
        series: Series.ArrayBounds,
      });
    }
    return out;
  }

  makeInvalidByContent(
    parameterName: string,
    minLength: number,
    maxLength: number | undefined,
    possibleGood: TrackingValue<V>[],
    possibleBad: TrackingValue<V>[],
  ): TrackingValue<V[]>[] {
    if (maxLength === 0) {
      return [];
    }

    const out: TrackingValue<V[]>[] = [];

    for (const bad of possibleBad) {
      const current: TrackingValue<V[]> = {
        value: [],
        reasonOfInterest: 'Invalid content',
        pathOfInterest: parameterName,
        series: Series.Valid,
      };
      let i = 0;

      const targetSize = Math.floor(
        ((maxLength ?? minLength + 10) - minLength) / 2,
      );

      // Add average length array
      while (i < minLength && i < targetSize) {
        i++;
        if (i === 1) {
          // Add one bad
          current.value.push(bad.value);
          current.pathOfInterest = '[]' + bad.pathOfInterest;
          current.reasonOfInterest = `Invalid Content: ${bad.reasonOfInterest}`;
          current.series = bad.series;
        }
        // Fill with good
        current.value.push(pickOne(possibleGood).value);
      }
      shuffle(current.value);
      out.push({
        value: [...current.value],
        reasonOfInterest: current.reasonOfInterest,
        pathOfInterest: current.pathOfInterest,
        series: current.series,
      });
    }
    return out;
  }
}

function mergeData<T>(
  ...entries: Array<TrackingValue<T>[]>
): TrackingValue<T>[] {
  const out: TrackingValue<T>[] = [];
  for (const entry of entries) {
    for (const value of entry) {
      out.push({
        value: value.value,
        pathOfInterest: value.pathOfInterest,
        reasonOfInterest: value.reasonOfInterest,
        series: value.series,
      });
    }
  }
  return out;
}

function notExists<T>(v: T | null | undefined | string): boolean {
  return v === null || v === undefined || v === OPTIONAL_BLANK;
}
