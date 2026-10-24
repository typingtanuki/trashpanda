import {randomUUID} from "node:crypto";

import {type TypeDescription, TypeType} from '../../schema/type-description';
import {shuffle} from '../../utils/list';
import {resolveSchemaStrict} from '../../utils/swagger-utils';
import type {DataGenerator, DataGeneratorProperties} from '../data-generator';
import {MAX_DEPTH} from '../data-generator-utils';
import {makeInvalidValues} from '../invalid-generator';
import type {TrackingValue} from '../possible-values';
import {Series} from '../series';
import {buildObject} from '../utils/build-object';
import {makeValidValues} from '../valid-generator';

export class ObjectDataGenerator<V> implements DataGenerator<V> {
    canHandle(properties: DataGeneratorProperties): boolean {
        if (properties.parameter.schema?.type === TypeType.Object) {
            return true;
        }
        return Boolean(properties.parameter.schema?.properties);
    }

    makeValid(properties: DataGeneratorProperties): TrackingValue<V>[] {
        const choices: Record<string, TrackingValue<unknown>[]> = {};
        let maxChoice = 0;

        const propertyMap = Object.entries(
            properties.parameter.schema?.properties ?? {},
        );
        const additional = properties.parameter.schema?.additionalProperties
        if (additional) {
            const propertyNames = properties.parameter.schema?.propertyNames;
            if (propertyNames) {
                const validProperties = makeValidValues(
                    {
                        schema: resolveSchemaStrict(propertyNames, properties.refs),
                        name: 'key',
                        in: 'data',
                        required: true,
                    },
                    properties.config,
                    properties.depth + 1,
                )
                for (const valid of validProperties) {
                    propertyMap.push([valid.value as string, additional]);
                }
            } else {
                propertyMap.push([randomUUID(), additional]);
            }
        }

        for (const [parameterName, property] of propertyMap) {
            if (properties.depth > MAX_DEPTH && !properties.parameter.required) {
                return [
                    {
                        value: null as unknown as V,
                        pathOfInterest: '.',
                        reasonOfInterest: 'Max depth reached',
                        series: Series.ValidCornerCase,
                    },
                ];
            }

            const values = makeValidValues(
                {
                    schema: resolveSchemaStrict(property, properties.refs),
                    name: parameterName,
                    in: 'data',
                    required: true,
                },
                properties.config,
                properties.depth + 1,
            );

            maxChoice = Math.max(maxChoice, values.length);
            shuffle(values);
            choices[parameterName] = values;
        }

        const out: TrackingValue<V>[] = [];
        for (let i = 0; i < maxChoice; i++) {
            out.push({
                value: buildObject<V>(choices, i),
                pathOfInterest: '.',
                reasonOfInterest: '',
                series: Series.Valid,
            });
        }
        return out;
    }

    makeInvalid(properties: DataGeneratorProperties): TrackingValue<V>[] {
        const choices: Record<string, TrackingValue<unknown>[]> = {};
        let maxChoice = 0;

        const names: string[] = Object.keys(
            properties.parameter.schema?.properties ?? {},
        );

        const out: TrackingValue<V>[] = [];
        let invalidValues: TrackingValue<unknown>[] = [];

        for (const targetName of names) {
            invalidValues = [];
            // Select a parameter to generate as "invalid"

            let skip = false;
            for (const [parameterName, property] of Object.entries(
                properties.parameter.schema?.properties ?? {},
            )) {
                if (properties.depth > MAX_DEPTH && !properties.parameter.required) {
                    return [
                        {
                            value: null as unknown as V,
                            pathOfInterest: '.',
                            reasonOfInterest: 'Max depth reached',
                            series: Series.InvalidCornerCase,
                        },
                    ];
                }

                const {
                    values,
                    valueSkip,
                }: {
                    values: TrackingValue<unknown>[];
                    valueSkip: boolean;
                } = this.makeInvalidForParameter(
                    targetName,
                    parameterName,
                    resolveSchemaStrict(property, properties.refs),
                    properties,
                );
                invalidValues = values;
                skip = skip || valueSkip;
                maxChoice = Math.max(maxChoice, values.length);
                shuffle(values);
                choices[parameterName] = values;
            }
            if (skip) {
                continue;
            }

            for (let i = 0; i < maxChoice; i++) {
                const invalid = invalidValues[i % invalidValues.length];
                if (!invalid) {
                    continue;
                }
                out.push({
                    value: buildObject<V>(choices, i),
                    reasonOfInterest: `Invalid ${invalid.reasonOfInterest}`,
                    pathOfInterest: targetName + '.' + invalid.pathOfInterest,
                    series: Series.Invalid,
                });
            }
        }

        const additional = properties.parameter.schema?.additionalProperties;
        const propertyNames = properties.parameter.schema?.propertyNames;
        if (additional && propertyNames) {
            const validValues = makeValidValues(
                {
                    schema: resolveSchemaStrict(additional, properties.refs),
                    name: 'value',
                    in: 'data',
                    required: true,
                },
                properties.config,
                properties.depth + 1,
            );
            if (validValues.length > 0) {
                const invalidNames = makeInvalidValues(
                    {
                        schema: resolveSchemaStrict(propertyNames, properties.refs),
                        name: 'key',
                        in: 'data',
                        required: true,
                    },
                    properties.config,
                    properties.depth + 1,
                );
                invalidNames.forEach((invalidName, index) => {
                    out.push({
                        value: {
                            [String(invalidName.value)]: validValues[index % validValues.length].value,
                        } as V,
                        pathOfInterest: String(invalidName.value),
                        reasonOfInterest: `Invalid property name: ${invalidName.reasonOfInterest}`,
                        series: Series.Invalid,
                    });
                });
            }
        }
        return out;
    }

    makeInvalidForParameter<W>(
        targetName: string,
        parameterName: string,
        property: TypeDescription,
        properties: DataGeneratorProperties,
    ): {
        values: TrackingValue<W>[];
        valueSkip: boolean;
    } {
        if (targetName === parameterName) {
            // Target parameter only will be invalid
            const values = makeInvalidValues<W>(
                {
                    schema: property,
                    name: parameterName,
                    in: 'data',
                    required: true,
                },
                properties.config,
                properties.depth + 1,
            );
            return {
                values,
                valueSkip: values.length === 0,
            };
        } else {
            // Non-target parameters will be valid
            return {
                values: makeValidValues<W>(
                    {
                        schema: property,
                        name: parameterName,
                        in: 'data',
                        required: true,
                    },
                    properties.config,
                    properties.depth + 1,
                ),
                valueSkip: false,
            };
        }
    }
}
