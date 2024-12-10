import { Test, TestGeneratorParameters } from '../utils/types';
import { computeMaxVariations } from '../generators/possible-values';
import { resolveApiParameters } from '../utils/api';
import { TrashPandaConfiguration } from '../utils/configurator';
import { checkAuthenticated } from './check-authenticated';
import { checkValidation } from './check-validation';

export function addAuthTests(
  index: number,
  out: Test[],
  parameters: TestGeneratorParameters,
  configuration: TrashPandaConfiguration,
): number {
  const api = parameters.api;
  const validBodies = parameters.validBodies;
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

      out.push({
        api: successApi,
        name: `${i} No token`,
        expectSuccess: api.securityHeaders.length === 0,
        executor: () => {
          return checkAuthenticated(
            successApi,
            null,
            successApi.securityHeaders.length === 0,
            body,
            configuration,
          );
        },
        errors: [],
      });
      out.push({
        api: successApi,
        name: `${i} Invalid token`,
        expectSuccess: api.securityHeaders.length === 0,
        executor: () => {
          return checkAuthenticated(
            successApi,
            'Not a token',
            successApi.securityHeaders.length === 0,
            body,
            configuration,
          );
        },
        errors: [],
      });
      out.push({
        api: successApi,
        name: `${i} Valid token, any data`,
        expectSuccess: true,
        executor: () => {
          return checkAuthenticated(
            successApi,
            configuration.token,
            true,
            body,
            configuration,
          );
        },
        errors: [],
      });
      out.push({
        api: successApi,
        name: `${i} Valid token, valid data`,
        expectSuccess: true,
        executor: () => {
          return checkValidation(successApi, true, body, configuration);
        },
        errors: [],
      });
    }
  }
  return i;
}
