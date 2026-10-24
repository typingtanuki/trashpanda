import { checkValidation } from './check-validation';
import { computeMaxVariations } from '../generators/possible-values';
import { OPTIONAL_BLANK } from '../generators/valid-generator';
import { resolveApiParameters } from '../utils/api';
import type { TrashPandaConfiguration } from '../utils/configurator';
import type { Test, TestGeneratorParameters } from '../utils/types';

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
    if (body.value === OPTIONAL_BLANK) {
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
      if (successApi === null) {
        continue;
      }

      out.push({
        api: successApi,
        name: `${i} Valid token access, invalid body`,
        expectSuccess: false,
        executor: (token: string) => {
          return checkValidation(successApi, token, false, body, configuration);
        },
        errors: [],
      });
    }
  }

  return i;
}
