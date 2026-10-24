import SwaggerParser from '@apidevtools/swagger-parser';
import {type OpenAPI, OpenAPIV3} from 'openapi-types';

import {ParameterLocation} from './generators/generator-configuration';
import {
    generateInvalidBodies,
    makeInvalid,
} from './generators/invalid-generator';
import {Series} from './generators/series';
import {
    generateValidBodies,
    limitVariations,
    makeValid,
} from './generators/valid-generator';
import type {ParameterDescription} from './schema/parameter-description';
import type {ReferenceDescription} from './schema/reference-description';
import {References} from './schema/references';
import type {
    MediaTypeDescription,
    TypeDescription,
} from './schema/type-description';
import {addAuthTests} from './tests/auth-tests';
import {addInvalidBodiesTests} from './tests/invalid-body-tests';
import {addInvalidDataTests} from './tests/invalid-data-tests';
import {addValidDataTests} from './tests/valid-data-tests';
import type {Api} from './utils/api';
import {BarType, CliManager} from './utils/cli-manager';
import {TestSuites, type TrashPandaConfiguration} from './utils/configurator';
import {removeValue} from './utils/list';
import {resolveSchema} from './utils/swagger-utils';
import type {
    ApiInfo,
    SecuredPath,
    Test,
    TestGeneratorParameters,
    TestsForApi,
    TestsForMethod,
} from './utils/types';

import PathsObject = OpenAPIV3.PathsObject;
import HttpMethods = OpenAPIV3.HttpMethods;
import PathItemObject = OpenAPIV3.PathItemObject;
import ParameterObject = OpenAPIV3.ParameterObject;
import OperationObject = OpenAPIV3.OperationObject;

interface ExtendedAPI extends OpenAPIV3.OperationObject {
    'x-duration'?: number;
}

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

        const documentV3 = document as OpenAPIV3.Document;
        const apis = this.extractApis(
            paths,
            refs,
            args,
            documentV3.security ?? [],
            documentV3.components?.securitySchemes ?? {},
        );
        apis.sort((a: Api, b: Api) => -a.path.localeCompare(b.path));

        CliManager.log(`Found ${apis.length} APIs...`);
        return {apis, refs, paths};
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
                    tests.push(test);
                    sub[test.api.method] = limitVariations(tests);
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

        const validBodies = generateValidBodies(
            api.body,
            false,
            refs,
            this.configuration.suites ?? [],
        );
        if (validBodies.length === 0) {
            validBodies.push({
                value: null,
                reasonOfInterest: 'no body',
                pathOfInterest: '.',
                series: Series.ValidCornerCase,
            });
        }

        const validLargeBodies = generateValidBodies(
            api.body,
            true,
            refs,
            this.configuration.suites ?? [],
        );

        const invalidBodies = generateInvalidBodies(
            api.body,
            false,
            refs,
            this.configuration.suites ?? [],
        );

        const path: PathItemObject<any> = paths[api.path];
        const pathEntry: (OperationObject<object> & SecuredPath) | undefined = path[api.method];
        if (!pathEntry) {
            throw new Error(`Missing API for ${api.method} ${api.path}`);
        }

        const inheritedParameters = (path.parameters ?? []) as ParameterObject[];
        const operationParameters = (pathEntry.parameters ?? []) as ParameterObject[];
        const parameters = [
            ...inheritedParameters.filter((parameter) =>
                !operationParameters.some(
                    (operationParameter) =>
                        operationParameter.name === parameter.name &&
                        operationParameter.in === parameter.in,
                ),
            ),
            ...operationParameters,
        ];
        const queryParameters = this.extractParameter('query', parameters, refs);
        const pathParameterValues = this.extractParameter('path', parameters, refs);

        const validQueryParameterVariations = queryParameters.map((param) => {
            return makeValid(param, {
                parameterLocation: ParameterLocation.Query,
                refs,
                suites: removeValue(
                    this.configuration.suites ?? [],
                    TestSuites.large_payloads,
                ),
            });
        });
        const invalidQueryParameterVariations = queryParameters.map((param) => {
            return makeInvalid(param, {
                parameterLocation: ParameterLocation.Query,
                refs,
                suites: removeValue(
                    this.configuration.suites ?? [],
                    TestSuites.large_payloads,
                ),
            });
        });

        const validPathParameterVariations = pathParameterValues.map((param) => {
            return makeValid(param, {
                parameterLocation: ParameterLocation.Path,
                refs,
                suites: removeValue(
                    this.configuration.suites ?? [],
                    TestSuites.large_payloads,
                ),
            });
        });
        const invalidPathParameterVariations = pathParameterValues.map((param) => {
            return makeInvalid(param, {
                parameterLocation: ParameterLocation.Path,
                refs,
                suites: removeValue(
                    this.configuration.suites ?? [],
                    TestSuites.large_payloads,
                ),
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

        if (out.length === 0) {
            CliManager.warn(
                `Generated ${out.length} tests for ${api.method} ${api.path}`,
            );
        }
        return out;
    }

    private checkSkipApi(skips: string[], name: string): boolean {
        for (const skip of skips) {
            if (skip.trim().length === 0) {
                continue;
            }

            if (name.includes(skip)) {
                return false;
            }
        }
        return true;
    }

    private checkIncludeApi(includes: string[], name: string): boolean {
        if (includes.length === 0) {
            return true;
        }
        for (const match of includes) {
            if (name.includes(match)) {
                return true;
            }
        }
        return false;
    }

    private apiMatch(name: string, args: string[]): boolean {
        if (!this.checkSkipApi(this.configuration.skip ?? [], name)) {
            return false;
        }

        if (args.length > 0) {
            return args.some((arg) => name.includes(arg));
        }

        return this.checkIncludeApi(this.configuration.match ?? [], name);
    }

    private extractApis(
        paths: PathsObject<string, any>,
        refs: References,
        args: string[],
        globalSecurity: OpenAPIV3.SecurityRequirementObject[],
        securitySchemes: Record<string, OpenAPIV3.SecuritySchemeObject | OpenAPIV3.ReferenceObject>,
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
                    const security = pathEntry.security ?? globalSecurity;
                    assertBearerSecurity(security, securitySchemes, `${method.toUpperCase()} ${name}`);
                    const body = prepareBody(
                        pathEntry.requestBody as OpenAPIV3.RequestBodyObject,
                        refs,
                        `${method.toUpperCase()} ${name}`,
                    );

                    const headers = security.flatMap((requirement) =>
                        Object.keys(requirement).map(() => 'Authorization'),
                    );

                    const possibleStatuses = Object.keys(pathEntry.responses);

                    const entry = pathEntry as ExtendedAPI;
                    let duration = 300;
                    if (entry['x-duration']) {
                        duration = entry['x-duration'];
                    }

                    apis.push({
                        possibleStatuses,
                        path: name,
                        rootPath: name,
                        method,
                        body: body,
                        duration,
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
        parameters: ParameterObject[],
        refs: References,
    ): ParameterDescription[] {
        const out: ParameterDescription[] = [];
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
                        style: parameter.style,
                        explode: parameter.explode,
                        schema: value,
                    });
                }
            }
        }
        return out;
    }
}

export function assertBearerSecurity(
    requirements: OpenAPIV3.SecurityRequirementObject[],
    schemes: Record<string, OpenAPIV3.SecuritySchemeObject | OpenAPIV3.ReferenceObject>,
    operation: string,
): void {
    for (const requirement of requirements) {
        for (const name of Object.keys(requirement)) {
            const scheme = schemes[name];
            if (!scheme || '$ref' in scheme || scheme.type !== 'http' || scheme.scheme.toLowerCase() !== 'bearer') {
                throw new Error(`Unsupported security scheme ${name} for ${operation}; only HTTP bearer is supported`);
            }
        }
    }
}

export function assertSupportedRequestMediaTypes(
    content: Record<string, unknown> | undefined,
    operation: string,
): void {
    if (content && Object.keys(content).length > 0 && !content['application/json']) {
        throw new Error(`Unsupported request media type for ${operation}; only application/json is supported`);
    }
}

function prepareBody(
    request: OpenAPIV3.RequestBodyObject | undefined,
    refs: References,
    operation: string,
): MediaTypeDescription {
    const bodyContent: Record<string, TypeDescription | undefined> = {};
    const body: MediaTypeDescription = {
        content: bodyContent,
    };

    const content = request?.content;

    assertSupportedRequestMediaTypes(content, operation);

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
