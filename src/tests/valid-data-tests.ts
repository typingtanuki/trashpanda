import { checkValidation } from './check-validation';
import { OPTIONAL_BLANK } from '../generators/valid-generator';
import { Series } from '../generators/series';
import { computeMaxVariations } from '../generators/possible-values';
import { resolveApiParameters } from '../utils/api';
import type { TrashPandaConfiguration } from '../utils/configurator';
import type { Test, TestGeneratorParameters } from '../utils/types';

export function addValidDataTests(
  index: number,
  out: Test[],
  parameters: TestGeneratorParameters,
  configuration: TrashPandaConfiguration,
): number {
  const api = parameters.api;
  const validBodies = parameters.validBodies;
  const validLargeBodies = parameters.validLargeBodies;
  const validQueryParameterVariations =
    parameters.validQueryParameterVariations;
  const validPathParameterVariations = parameters.validPathParameterVariations;

  const maxVariations = Math.max(
    computeMaxVariations(
      validQueryParameterVariations,
      validPathParameterVariations,
    ),
    1,
  );

  let i = index;
  for (const body of validBodies) {
    for (let j = 0; j < maxVariations; j++) {
      i++;
      const successApi = resolveApiParameters(
        api,
        validQueryParameterVariations,
        validPathParameterVariations,
        j,
      );
      if (successApi === null) {
        continue;
      }

      out.push({
        api: successApi,
        name: `${i} Valid token, valid data`,
        expectSuccess: true,
        executor: (token: string) => {
          return checkValidation(successApi, token, true, body, configuration);
        },
        errors: [],
      });
    }
  }

  for (const body of validLargeBodies) {
    for (let j = 0; j < maxVariations; j++) {
      i++;
      const successApi = resolveApiParameters(
        api,
        validQueryParameterVariations,
        validPathParameterVariations,
        j,
      );
      if (successApi === null) {
        continue;
      }

      out.push({
        api: successApi,
        name: `${i} Valid token, large data`,
        expectSuccess: true,
        executor: (token: string) => {
          return checkValidation(successApi, token, true, body, configuration);
        },
        errors: [],
      });
    }
  }

  for (const parameter of validQueryParameterVariations) {
    if (parameter.parameter.required === true) continue;

    const omittedParameters = validQueryParameterVariations.map((query) =>
      query.parameter.name === parameter.parameter.name
        ? {
            ...query,
            values: [{
              value: OPTIONAL_BLANK,
              pathOfInterest: query.parameter.name,
              reasonOfInterest: 'optional parameter omitted',
              series: Series.ValidCornerCase,
            }],
          }
        : query,
    );
    for (const body of validBodies) {
      const successApi = resolveApiParameters(
        api,
        omittedParameters,
        validPathParameterVariations,
        0,
      );
      if (successApi === null) continue;

      i++;
      out.push({
        api: successApi,
        name: `${i} Optional query parameter ${parameter.parameter.name} omitted`,
        expectSuccess: true,
        executor: (token: string) =>
          checkValidation(successApi, token, true, body, configuration),
        errors: [],
      });
    }
  }

  return i;
}
