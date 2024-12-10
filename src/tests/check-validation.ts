import { Api } from '../utils/api';
import { ApiResponseDetails } from '../utils/types';
import { rest, RestResponse } from '../utils/rest';
import { match, P } from 'ts-pattern';
import {
  checkMissingStatus,
  isServerFailure,
  isSuccess,
} from '../utils/status-utils';
import { TrashPandaConfiguration } from '../utils/configurator';
import { TrackingValue } from '../generators/possible-values';

export async function checkValidation(
  api: Api,
  expectSuccess: boolean,
  body: TrackingValue<unknown>,
  configuration: TrashPandaConfiguration,
): Promise<ApiResponseDetails> {
  const response: RestResponse = await rest(
    configuration.api,
    configuration.token,
    api,
    body,
  );

  let cause = match({
    status: response.status,
    expectSuccess,
  })
    .with(
      {
        status: -1,
        expectSuccess: P.boolean,
      },
      () => {
        return 'Connection failed';
      },
    )
    .with(
      {
        status: 400,
        expectSuccess: false,
      },
      () => {
        return null;
      },
    )
    .with(
      {
        status: 400,
        expectSuccess: true,
      },
      () => {
        return 'Validation error on valid payload';
      },
    )
    .with(
      {
        status: 404,
        expectSuccess: P.boolean,
      },
      () => {
        return null;
      },
    )
    .with(
      {
        status: 409,
        expectSuccess: P.boolean,
      },
      () => {
        return null;
      },
    )
    .with(
      {
        status: P.when((v) => isServerFailure(v)),
        expectSuccess: P.boolean,
      },
      () => {
        return `Server crash`;
      },
    )
    .with(
      {
        status: 401,
        expectSuccess: P.boolean,
      },
      (value) => {
        if (api.rootPath === configuration.loginEndpoint) {
          return null;
        }
        return `Unexpected 401 for ${JSON.stringify(value)}`;
      },
    )
    .with(
      {
        status: P.when((v) => isSuccess(v, api.method)),
        expectSuccess: true,
      },
      () => {
        return null;
      },
    )
    .otherwise((value) => {
      return `OK? ${response.status} ${response.responseText} for ${JSON.stringify(value)}`;
    });

  if (
    cause === null &&
    checkMissingStatus(
      api.possibleStatuses,
      response.status,
      configuration.extra,
    )
  ) {
    // We succeeded, but the status is undocumented
    cause = `Status ${response.status} is not in API definition, found ${api.possibleStatuses.join(', ')}`;
  }

  return {
    cause,
    body,
    headers: response.headers,
    responseText: response.responseText,
    status: response.status,
    statusText: response.statusText,
    url: configuration.api + api.path,
  };
}
