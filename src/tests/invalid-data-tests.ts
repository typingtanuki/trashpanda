import { checkValidation } from './check-validation';
import { computeMaxVariations } from '../generators/possible-values';
import { Series } from '../generators/series';
import { OPTIONAL_BLANK } from '../generators/valid-generator';
import { resolveApiParameters } from '../utils/api';
import type { TrashPandaConfiguration } from '../utils/configurator';
import type { Test, TestGeneratorParameters } from '../utils/types';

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
      for (const parameter of validQueryParameterVariations) {
        if (!parameter.parameter.required) continue;

        const missingQueryParameters = validQueryParameterVariations.map((query) =>
          query.parameter.name === parameter.parameter.name
            ? {
                ...query,
                values: [{
                  value: OPTIONAL_BLANK,
                  pathOfInterest: query.parameter.name,
                  reasonOfInterest: 'required parameter omitted',
                  series: Series.InvalidCornerCase,
                }],
              }
            : query,
        );
        const missingParameterApi = resolveApiParameters(
          api,
          missingQueryParameters,
          validPathParameterVariations,
          j,
        );
        if (missingParameterApi !== null) {
          out.push({
            api: missingParameterApi,
            name: `${i} Missing required query parameter ${parameter.parameter.name}`,
            expectSuccess: false,
            executor: (token: string) =>
              checkValidation(missingParameterApi, token, false, body, configuration),
            errors: [],
          });
        }
      }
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

      if (
        failurePathApi !== null &&
        Object.keys(failurePathApi.resolvedPathParameters).length > 0
      ) {
        out.push({
          api: failurePathApi,
          name: `${i} Valid token, invalid path parameters`,
          expectSuccess: false,
          executor: (token: string) => {
            return checkValidation(
              failurePathApi,
              token,
              false,
              body,
              configuration,
            );
          },
          errors: [],
        });
      }
      if (
        failureQueryApi !== null &&
        Object.keys(failureQueryApi.resolvedQueryParameters).length > 0
      ) {
        out.push({
          api: failureQueryApi,
          name: `${i} Valid token, invalid query parameters`,
          expectSuccess: false,
          executor: (token: string) => {
            return checkValidation(
              failureQueryApi,
              token,
              false,
              body,
              configuration,
            );
          },
          errors: [],
        });
      }
      if (body.reasonOfInterest !== 'no body' && successApi !== null) {
        out.push({
          api: successApi,
          name: `${i} Valid token, missing body`,
          expectSuccess: false,
          executor: (token: string) => {
            return checkValidation(
              successApi,
              token,
              false,
              {
                value: OPTIONAL_BLANK,
                reasonOfInterest: 'missing body',
                pathOfInterest: '.',
                series: Series.InvalidCornerCase,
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
