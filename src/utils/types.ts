import { OpenAPIV3 } from 'openapi-types';
import { Api } from './api';
import { PossibleValues, TrackingValue } from '../generators/possible-values';

import PathsObject = OpenAPIV3.PathsObject;
import { References } from '../schema/references';

export interface SecuredPath {
  security?: [{ [id: string]: string[] }];
}

export interface ErrorInfo {
  testName: string;
  test: Test;
  response: ApiResponseDetails;
}

export interface Test {
  api: Api;
  name: string;
  expectSuccess: boolean;
  executor: () => Promise<ApiResponseDetails>;
  errors: ErrorInfo[];
}

export interface ApiResponseDetails {
  cause: string | null;
  headers: Record<string, string>;
  body: TrackingValue<unknown>;
  url: string;
  status: number;
  statusText: string;
  responseText: string;
}

export interface TestGeneratorParameters {
  validBodies: TrackingValue<unknown>[];
  invalidBodies: TrackingValue<unknown>[];
  validLargeBodies: TrackingValue<unknown>[];
  api: Api;
  validQueryParameterVariations: PossibleValues<unknown>[];
  invalidQueryParameterVariations: PossibleValues<unknown>[];
  validPathParameterVariations: PossibleValues<unknown>[];
  invalidPathParameterVariations: PossibleValues<unknown>[];
}

export interface TestsForMethod {
  [id: string]: Test[];
}

export interface TestsForApi {
  [id: string]: TestsForMethod;
}

export interface ApiInfo {
  apis: Api[];
  refs: References;
  paths: PathsObject<string, any>;
}
