import { TypeType } from '../../schema/type-description';
import type { DataGenerator, DataGeneratorProperties } from '../data-generator';
import type { TrackingValue } from '../possible-values';
import { invalidNumbers } from '../utils/invalid-numbers';
import { validNumbers } from '../utils/valid-numbers';
import { wildCasts } from '../utils/wild-casts';

export class NumberDataGenerator implements DataGenerator<number> {
  canHandle(properties: DataGeneratorProperties): boolean {
    return (
      isNumber(properties.parameter.schema?.type) ||
      isInteger(properties.parameter.schema?.type)
    );
  }

  makeValid(properties: DataGeneratorProperties): TrackingValue<number>[] {
    const min = properties.parameter.schema?.minimum;
    const max = properties.parameter.schema?.maximum;

    return validNumbers(
      properties.parameter.name,
      properties.config,
      isInteger(properties.parameter.schema?.type),
      min,
      max,
    );
  }

  makeInvalid(properties: DataGeneratorProperties): TrackingValue<number>[] {
    const min = properties.parameter.schema?.minimum;
    const max = properties.parameter.schema?.maximum;

    return wildCasts(
      invalidNumbers(
        properties.parameter.name,
        properties.config,
        isInteger(properties.parameter.schema?.type),
        min,
        max,
      ),
    );
  }
}

function isNumber(type: TypeType | undefined): boolean {
  return type === TypeType.Number;
}

function isInteger(type: TypeType | undefined): boolean {
  return type === TypeType.Integer;
}
