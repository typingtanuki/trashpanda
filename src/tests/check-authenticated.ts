import { match, P } from 'ts-pattern';

import { TrackingValue } from '../generators/possible-values';
import { Api } from '../utils/api';
import { TrashPandaConfiguration } from '../utils/configurator';
import { rest, RestResponse } from '../utils/rest';
import { safeStringify } from '../utils/safe-stringify';
import {
  checkMissingStatus,
  isServerFailure,
  isSuccess,
  isValidation,
} from '../utils/status-utils';
import { ApiResponseDetails } from '../utils/types';

export async function checkAuthenticated(
  api: Api,
  token: string | null,
  expectSuccess: boolean,
  body: TrackingValue<unknown>,
  configuration: TrashPandaConfiguration,
): Promise<ApiResponseDetails> {
  const response: RestResponse = await rest(
    configuration.api,
    token,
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
        expectSuccess: true,
      },
      (value) => {
        return `Unexpected 401 for ${safeStringify(value)}`;
      },
    )
    .with(
      {
        status: 401,
        expectSuccess: false,
      },
      () => {
        return null;
      },
    )
    .with(
      {
        status: P.number,
        expectSuccess: false,
      },
      (value) => {
        return `Could access API without authentication for ${safeStringify(value)}`;
      },
    )
    .with(
      {
        status: P.when((v) => isSuccess(v, api.method) || isValidation(v)),
        expectSuccess: true,
      },
      () => {
        return null;
      },
    )
    .otherwise((value) => {
      return `OK? ${response.status} ${response.responseText} for ${safeStringify(value)}`;
    });

  if (
    cause === null &&
    checkMissingStatus(
      api.possibleStatuses,
      response.status,
      configuration.suites,
    )
  ) {
    // We succeeded, but the status is undocumented
    cause = `Status ${response.status} is not in API definition, found ${api.possibleStatuses.join(', ')}`;
  }

  return {
    ...response,
    cause,
    body,
    url: configuration.api + api.path,
  };
}
