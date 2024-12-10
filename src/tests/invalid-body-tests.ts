import { Test, TestGeneratorParameters } from '../utils/types';
import { computeMaxVariations } from '../generators/possible-values';
import { resolveApiParameters } from '../utils/api';
import { checkValidation } from './check-validation';
import { TrashPandaConfiguration } from '../utils/configurator';

export function addInvalidBodiesTests(
  index: number,
  out: Test[],
  parameters: TestGeneratorParameters,
  configuration: TrashPandaConfiguration,
): number {
  const invalidBodies = parameters.invalidBodies;
  const api = parameters.api;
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
  for (const body of invalidBodies) {
    if (body.value === null) {
      continue;
    }

    for (let j = 0; j < maxVariations; j++) {
      i++;
      const successApi = resolveApiParameters(
        api,
        validQueryParameterVariations,
        validPathParameterVariations,
        j,
      );
      out.push({
        api: successApi,
        name: `${i} Valid token access, invalid body`,
        expectSuccess: false,
        executor: () => {
          return checkValidation(successApi, false, body, configuration);
        },
        errors: [],
      });
    }
  }

  return i;
}
