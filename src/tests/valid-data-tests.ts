import { checkValidation } from './check-validation';
import { computeMaxVariations } from '../generators/possible-values';
import { resolveApiParameters } from '../utils/api';
import { TrashPandaConfiguration } from '../utils/configurator';
import { Test, TestGeneratorParameters } from '../utils/types';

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

  return i;
}
