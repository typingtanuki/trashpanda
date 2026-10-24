import { checkAuthenticated } from './check-authenticated';
import { checkValidation } from './check-validation';
import { computeMaxVariations } from '../generators/possible-values';
import { resolveApiParameters } from '../utils/api';
import type { TrashPandaConfiguration } from '../utils/configurator';
import type { Test, TestGeneratorParameters } from '../utils/types';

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

      if (successApi === null) {
        continue;
      }

      const succeedWhenNoAuth = successApi.securityHeaders.length === 0;

      out.push({
        api: successApi,
        name: `${i} No token`,
        expectSuccess: api.securityHeaders.length === 0,
        executor: (_token: string) => {
          return checkAuthenticated(
            successApi,
            null,
            succeedWhenNoAuth,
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
        executor: (_token: string) => {
          return checkAuthenticated(
            successApi,
            'Not a token',
            succeedWhenNoAuth,
            body,
            configuration,
          );
        },
        errors: [],
      });
      out.push({
        api: successApi,
        name: `${i} Truncated Token`,
        expectSuccess: api.securityHeaders.length === 0,
        executor: (token: string) => {
          return checkAuthenticated(
            successApi,
            token.slice(0, -1),
            succeedWhenNoAuth,
            body,
            configuration,
          );
        },
        errors: [],
      });
      out.push({
        api: successApi,
        name: `${i} Expanded Token`,
        expectSuccess: api.securityHeaders.length === 0,
        executor: (token: string) => {
          return checkAuthenticated(
            successApi,
            token + 'zz',
            succeedWhenNoAuth,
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
        executor: (token: string) => {
          return checkAuthenticated(
            successApi,
            token,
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
        executor: (token: string) => {
          return checkValidation(successApi, token, true, body, configuration);
        },
        errors: [],
      });
    }
  }
  return i;
}
