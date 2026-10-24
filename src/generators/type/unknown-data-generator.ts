import {randomUUID} from "node:crypto";

import {TypeType} from '../../schema/type-description';
import type {DataGenerator, DataGeneratorProperties} from '../data-generator';
import type {TrackingValue} from '../possible-values';
import {Series} from '../series';

export class UnknownDataGenerator implements DataGenerator<unknown> {
    canHandle(properties: DataGeneratorProperties): boolean {
        return properties.parameter.schema?.type === TypeType.Unknown;
    }

    makeValid(properties: DataGeneratorProperties): TrackingValue<unknown>[] {
        return [
            {
                value: true,
                pathOfInterest: properties.parameter.name,
                reasonOfInterest: 'unknown as boolean true',
                series: Series.Valid,
            },
            {
                value: false,
                pathOfInterest: properties.parameter.name,
                reasonOfInterest: 'unknown as boolean false',
                series: Series.Valid,
            },
            {
                value: '',
                pathOfInterest: properties.parameter.name,
                reasonOfInterest: 'unknown as blank string',
                series: Series.Valid,
            },
            {
                value: 'abc',
                pathOfInterest: properties.parameter.name,
                reasonOfInterest: 'unknown as string',
                series: Series.Valid,
            },
            {
                value: {},
                pathOfInterest: properties.parameter.name,
                reasonOfInterest: 'unknown as empty object',
                series: Series.Valid,
            },
            {
                value: {
                    aaa: 'aaa',
                    bbb: 12
                },
                pathOfInterest: properties.parameter.name,
                reasonOfInterest: 'unknown as object',
                series: Series.Valid,
            },
            {
                value: [],
                pathOfInterest: properties.parameter.name,
                reasonOfInterest: 'unknown as empty array',
                series: Series.Valid,
            },
            {
                value: ['aaa', 12],
                pathOfInterest: properties.parameter.name,
                reasonOfInterest: 'unknown as array',
                series: Series.Valid,
            },
            {
                value: randomUUID(),
                pathOfInterest: properties.parameter.name,
                reasonOfInterest: 'unknown as UUID',
                series: Series.Valid,
            },
            {
                value: 12,
                pathOfInterest: properties.parameter.name,
                reasonOfInterest: 'unknown as integer',
                series: Series.Valid,
            },
            {
                value: 12.5,
                pathOfInterest: properties.parameter.name,
                reasonOfInterest: 'unknown as double',
                series: Series.Valid,
            },
        ];
    }

    makeInvalid(_properties: DataGeneratorProperties): TrackingValue<unknown>[] {
        return [];
    }
}
