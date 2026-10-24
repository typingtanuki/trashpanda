import { OpenAPIV3 } from 'openapi-types';

import type { Api } from './api';
import type { PossibleValues, TrackingValue } from '../generators/possible-values';
import type { References } from '../schema/references';

import PathsObject = OpenAPIV3.PathsObject;

export interface SecuredPath {
  security?: [{ [id: string]: string[] }];
}

export interface ErrorInfo {
  testName: string;
  test: Test;
  response: ApiResponseDetails;
}

export type ProtocolTestExecutor = (token: string) => Promise<ApiResponseDetails>;

export interface Test {
  api: Api;
  name: string;
  expectSuccess: boolean;
  executor: ProtocolTestExecutor;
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
  responseHeaders: Record<string, string>;
  duration: number;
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
