import { OpenAPI, OpenAPIV3 } from 'openapi-types';
import { Api } from './utils/api';
import SwaggerParser from '@apidevtools/swagger-parser';
import { BarType, CliManager } from './utils/cli-manager';
import { generateValidBodies, makeValid } from './generators/valid-generator';
import {
  generateInvalidBodies,
  makeInvalid,
} from './generators/invalid-generator';
import { TrashPandaConfiguration } from './utils/configurator';
import { resolveSchema } from './utils/swagger-utils';
import { handleCode } from './utils/status-utils';
import {
  ApiInfo,
  SecuredPath,
  Test,
  TestGeneratorParameters,
  TestsForApi,
  TestsForMethod,
} from './utils/types';
import { addAuthTests } from './tests/auth-tests';
import { addInvalidDataTests } from './tests/invalid-data-tests';
import { addValidDataTests } from './tests/valid-data-tests';
import { addInvalidBodiesTests } from './tests/invalid-body-tests';
import { References } from './schema/references';
import { ParameterDescription } from './schema/parameter-description';
import {
  MediaTypeDescription,
  TypeDescription,
} from './schema/type-description';
import PathsObject = OpenAPIV3.PathsObject;
import HttpMethods = OpenAPIV3.HttpMethods;
import PathItemObject = OpenAPIV3.PathItemObject;
import ParameterObject = OpenAPIV3.ParameterObject;
import OperationObject = OpenAPIV3.OperationObject;
import { ReferenceDescription } from './schema/reference-description';

export class ApiManager {
  constructor(private readonly configuration: TrashPandaConfiguration) {}

  async scanApis(args: string[]): Promise<ApiInfo> {
    const document: OpenAPI.Document = await SwaggerParser.parse(
      this.configuration.swagger,
    );
    const refs: References = new References(
      await SwaggerParser.resolve(document),
    );
    const paths: PathsObject<string, any> = document.paths as any;

    const apis = this.extractApis(paths, refs, args);

    CliManager.log(`Found ${apis.length} APIs...`);
    return { apis, refs, paths };
  }

  prepare(apiInfo: ApiInfo): TestsForApi {
    const apis = apiInfo.apis;
    const refs = apiInfo.refs;
    const paths = apiInfo.paths;

    const out: TestsForApi = {};
    const bar = CliManager.makeBar(
      apis.length,
      'Generating tests',
      BarType.COUNT,
    );

    try {
      for (const api of apis) {
        bar?.increment();

        const sub: TestsForMethod = out[api.rootPath] ?? {};
        out[api.rootPath] = sub;
        for (const test of this.makeTests(api, paths, refs)) {
          const tests = sub[test.api.method] ?? [];
          sub[test.api.method] = tests;
          tests.push(test);
        }
      }
    } finally {
      bar?.stop();
    }

    return out;
  }

  makeTests(
    api: Api,
    paths: PathsObject<string, any>,
    refs: References,
  ): Test[] {
    const out: Test[] = [];

    const validBodies = generateValidBodies(api.body, false, refs);

    const validLargeBodies = generateValidBodies(api.body, true, refs);

    const invalidBodies = generateInvalidBodies(api.body, false, refs);

    const path: PathItemObject<any> = paths[api.path];
    const pathEntry: PathItemObject<any> & SecuredPath = path[api.method];
    if (!pathEntry) {
      throw new Error(`Missing API for ${api.method} ${api.path}`);
    }

    const queryParameters: ParameterDescription[] = this.extractParameter(
      'query',
      pathEntry,
      refs,
    );
    const pathParameters: ParameterDescription[] = this.extractParameter(
      'path',
      pathEntry,
      refs,
    );

    const validQueryParameterVariations = queryParameters.map((param) => {
      return makeValid(param, {
        flattensToString: true,
        canBeBlank: true,
        dbOversizeTest: false,
        refs,
      });
    });
    const invalidQueryParameterVariations = queryParameters.map((param) => {
      return makeInvalid(param, {
        flattensToString: true,
        canBeBlank: true,
        dbOversizeTest: false,
        refs,
      });
    });

    const validPathParameterVariations = pathParameters.map((param) => {
      return makeValid(param, {
        flattensToString: true,
        canBeBlank: false,
        dbOversizeTest: false,
        refs,
      });
    });
    const invalidPathParameterVariations = pathParameters.map((param) => {
      return makeInvalid(param, {
        flattensToString: true,
        canBeBlank: false,
        dbOversizeTest: false,
        refs,
      });
    });

    const testParameters: TestGeneratorParameters = {
      api,
      validBodies,
      validLargeBodies,
      invalidBodies,
      validQueryParameterVariations,
      invalidQueryParameterVariations,
      validPathParameterVariations,
      invalidPathParameterVariations,
    };

    let index = 0;

    if (this.configuration.hasAuth) {
      index = addAuthTests(index, out, testParameters, this.configuration);
    }
    index = addValidDataTests(index, out, testParameters, this.configuration);
    index = addInvalidDataTests(index, out, testParameters, this.configuration);
    addInvalidBodiesTests(index, out, testParameters, this.configuration);

    return out;
  }

  private apiMatch(name: string, args: string[]): boolean {
    let match = args.length === 0;
    for (const skip of this.configuration.skip ?? []) {
      if (skip.trim().length === 0) {
        continue;
      }

      if (name.includes(skip)) {
        match = false;
      }
    }

    for (const arg of args) {
      if (name.includes(arg)) {
        match = true;
        break;
      }
    }

    return match;
  }

  private extractApis(
    paths: PathsObject<string, any>,
    refs: References,
    args: string[],
  ): Api[] {
    const apiNames: string[] = Object.keys(paths);
    apiNames.sort();

    const apis: Api[] = [];
    for (const name of apiNames) {
      const item: PathItemObject<object> = paths[name];

      if (!this.apiMatch(name, args)) {
        continue;
      }

      for (const method of Object.values(HttpMethods)) {
        const pathEntry: OperationObject<object> | undefined = item[method];
        if (pathEntry) {
          const body = prepareBody(
            pathEntry.requestBody as OpenAPIV3.RequestBodyObject,
            refs,
          );

          const headers = (pathEntry.security ?? []).map((s) =>
            Object.keys(s)[0].replaceAll('access-token', 'Authorization'),
          );

          const possibleStatuses: number[] = [];
          const codes = Object.keys(pathEntry.responses);
          for (const code of codes) {
            possibleStatuses.push(handleCode(code, method));
          }

          apis.push({
            possibleStatuses,
            path: name,
            rootPath: name,
            method,
            body: body,
            securityHeaders: headers,
            resolvedQueryParameters: {},
            resolvedPathParameters: {},
          });
        }
      }
    }
    return apis;
  }

  private extractParameter(
    type: string,
    pathEntry: PathItemObject<any>,
    refs: References,
  ): ParameterDescription[] {
    const out: ParameterDescription[] = [];
    const parameters: ParameterObject[] = [
      ...(pathEntry.parameters as ParameterObject[]),
    ];
    for (const parameter of parameters) {
      if (parameter.in === type) {
        const value = resolveSchema(
          parameter.schema as ReferenceDescription,
          refs,
        );
        if (value) {
          out.push({
            in: parameter.in,
            name: parameter.name,
            required: parameter.required,
            schema: value,
          });
        }
      }
    }
    return out;
  }
}

function prepareBody(
  request: OpenAPIV3.RequestBodyObject | undefined,
  refs: References,
): MediaTypeDescription {
  const bodyContent: Record<string, TypeDescription | undefined> = {};
  const body: MediaTypeDescription = {
    content: bodyContent,
  };

  const content = request?.content;

  if (content) {
    for (const [media, type] of Object.entries(content)) {
      bodyContent[media] = resolveSchema(
        type.schema as ReferenceDescription,
        refs,
      );
    }
  }

  return body;
}
