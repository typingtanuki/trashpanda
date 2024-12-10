import { Test, TestGeneratorParameters } from '../utils/types';
import { computeMaxVariations } from '../generators/possible-values';
import { resolveApiParameters } from '../utils/api';
import { checkValidation } from './check-validation';
import { TrashPandaConfiguration } from '../utils/configurator';

export function addInvalidDataTests(
  index: number,
  out: Test[],
  parameters: TestGeneratorParameters,
  configuration: TrashPandaConfiguration,
): number {
  const api = parameters.api;
  const validBodies = parameters.validBodies;
  const validQueryParameterVariations =
    parameters.validQueryParameterVariations;
  const invalidQueryParameterVariations =
    parameters.invalidQueryParameterVariations;
  const validPathParameterVariations = parameters.validPathParameterVariations;
  const invalidPathParameterVariations =
    parameters.invalidPathParameterVariations;

  const maxVariations = Math.max(
    computeMaxVariations(
      validQueryParameterVariations,
      invalidQueryParameterVariations,
      validPathParameterVariations,
      invalidPathParameterVariations,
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
      const failurePathApi = resolveApiParameters(
        api,
        validQueryParameterVariations,
        invalidPathParameterVariations,
        j,
      );
      const failureQueryApi = resolveApiParameters(
        api,
        invalidQueryParameterVariations,
        validPathParameterVariations,
        j,
      );

      if (Object.keys(failurePathApi.resolvedPathParameters).length > 0) {
        out.push({
          api: failurePathApi,
          name: `${i} Valid token, invalid path parameters`,
          expectSuccess: false,
          executor: () => {
            return checkValidation(failurePathApi, false, body, configuration);
          },
          errors: [],
        });
      }
      if (Object.keys(failureQueryApi.resolvedQueryParameters).length > 0) {
        out.push({
          api: failureQueryApi,
          name: `${i} Valid token, invalid query parameters`,
          expectSuccess: false,
          executor: () => {
            return checkValidation(failureQueryApi, false, body, configuration);
          },
          errors: [],
        });
      }
      if (body.value) {
        out.push({
          api: successApi,
          name: `${i} Valid token, missing body`,
          expectSuccess: false,
          executor: () => {
            return checkValidation(
              successApi,
              false,
              {
                value: null,
                reasonOfInterest: 'missing body',
                pathOfInterest: '.',
              },
              configuration,
            );
          },
          errors: [],
        });
      }
    }
  }
  return i;
}
