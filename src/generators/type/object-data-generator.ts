import { DataGenerator, DataGeneratorProperties } from '../data-generator';
import { makeValidValues } from '../valid-generator';
import { makeInvalidValues } from '../invalid-generator';
import { shuffle } from '../../utils/list';
import { MAX_DEPTH } from '../data-generator-utils';
import { TrackingValue } from '../possible-values';
import { buildObject } from '../utils/build-object';
import { TypeDescription, TypeType } from '../../schema/type-description';
import { resolveSchemaStrict } from '../../utils/swagger-utils';

export class ObjectDataGenerator<V> implements DataGenerator<V> {
  canHandle(properties: DataGeneratorProperties): boolean {
    return properties.parameter.schema?.type === TypeType.Object;
  }

  makeValid(properties: DataGeneratorProperties): TrackingValue<V>[] {
    const choices: Record<string, TrackingValue<unknown>[]> = {};
    let maxChoice = 0;
    for (const [parameterName, property] of Object.entries(
      properties.parameter.schema?.properties ?? {},
    )) {
      if (properties.depth > MAX_DEPTH && !properties.parameter.required) {
        return [
          {
            value: null as unknown as V,
            pathOfInterest: '.',
            reasonOfInterest: 'Max depth reached',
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
      });
    }
    return out;
  }

  makeInvalid(properties: DataGeneratorProperties): TrackingValue<V>[] {
    const choices: Record<string, TrackingValue<unknown>[]> = {};
    let maxChoice = 0;

    let names: string[] = Object.keys(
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
