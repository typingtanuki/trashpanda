import {TrackingValue} from '../generators/possible-values';
import {Series} from '../generators/series';
import {BLANK_CHARS_BASIC} from "../generators/utils/valid-strings";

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
        if (maximum !== undefined && value.value <= maximum) {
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
    trimmed: boolean,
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

        const length = lengthOfValue(value.value, trimmed);

        if (minimum !== undefined && length >= minimum) {
            continue;
        }
        if (maximum !== undefined && length <= maximum) {
            continue;
        }
        if (minimum === undefined && maximum === undefined) {
            continue;
        }

        out.push({
            ...value,
            reasonOfInterest: 'Out of length limits: ' + value.reasonOfInterest,
        });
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
    trimmed: boolean,
): TrackingValue<T>[] {
    const out: TrackingValue<T>[] = [];
    for (const value of values) {
        const length = lengthOfValue(value.value, trimmed);

        if (minimum !== undefined && length < minimum) {
            continue;
        }
        if (maximum !== undefined && length > maximum) {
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
        series: Series.Valid,
    };
}

function lengthOfValue<T extends { length: number }>(
    value: T | string,
    trimmed: boolean,
): number {
    if (trimmed && typeof value === 'string') {
        let trimmedValue = (value as string).trim();
        for (const char of [...BLANK_CHARS_BASIC, ...BLANK_CHARS_BASIC]) {
            trimmedValue = trimmedValue.replaceAll(char, ' ');
        }
        return trimmedValue.trim().length;
    }
    return value.length;
}
