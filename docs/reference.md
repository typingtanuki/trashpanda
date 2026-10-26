# Reference

## Commands

| Command        | Behavior                                                                                |
| -------------- | --------------------------------------------------------------------------------------- |
| `pnpm install` | Install dependencies.                                                                   |
| `pnpm build`   | Run lint, then compile TypeScript with the project build configuration.                 |
| `pnpm lint`    | Run `biome check .` (format, lint, and other configured checks).                        |
| `pnpm trash`   | Run the built CLI; `pnpm trash -- --config file.json` loads a config non-interactively. |
| `pnpm test`    | Build and run unit plus mock-server integration tests.                                  |
| `pnpm mock`    | Start the local mock API on `127.0.0.1:4317` (override with `PORT`).                    |

The CLI is interactive. Additional positional arguments are endpoint-path substring filters.

## Configuration

Configuration is prompted interactively and optionally saved as `trashpanda-<project>.json` in the current directory.

| Field                           | Meaning                                                                            |
| ------------------------------- | ---------------------------------------------------------------------------------- |
| `swagger`                       | OpenAPI/Swagger source, local path or URL.                                         |
| `api`                           | Base URL of the API under test.                                                    |
| `hasAuth`                       | Whether to obtain and use an authentication token.                                 |
| `user`, `password`              | Login credentials. Blank input reuses a password only from a loaded legacy config. |
| `loginEndpoint`, `loginPayload` | Login request endpoint and payload.                                                |
| `skip`                          | Endpoint substrings to exclude.                                                    |
| `match`                         | When nonempty, endpoint substrings to include.                                     |
| `suites`                        | Selected test-suite identifiers.                                                   |

Saved JSON is plain text, but newly saved configurations clear the password. Older config files may still contain a password; inspect and remove it before sharing or committing. A blank password prompt can reuse a password from a loaded legacy config.

## Requirements for test generation

TrashPanda requires an OpenAPI/Swagger document that Swagger Parser can read and resolve, plus a reachable HTTP or HTTPS API base URL. To generate meaningful cases, describe each operation's request body and query/path parameters with schemas (types, formats, required fields, bounds, enums, arrays/objects, and references where applicable). Underspecified schemas produce fewer or less useful cases; the tool does not infer undocumented business rules. Request bodies must use `application/json`; operations declaring only other body media types are rejected. Only HTTP bearer authentication is supported.

## What the checks cover

TrashPanda sends generated requests and judges results mainly from HTTP status codes and observed response times. It does not review API architecture/design, validate response bodies against OpenAPI response schemas, connect to or inspect a database, verify persisted state or transactions, or prove that an injection string was safely handled. A successful HTTP response cannot prove database correctness. Add service-level integration tests for database constraints, ownership/isolation, side effects, and business invariants.

- **Contract/status checks:** When `statuses` is selected, successful responses must use a response code declared for the operation or covered by a declared range/default. The tool also treats many 4xx responses as rejection for invalid requests. This is a narrow response-code contract check, not a complete API design review.
- **Request payload validation:** Generated schema-conforming examples should be accepted; generated invalid types, values, missing required query values, missing bodies, and optional-parameter omissions are checked for expected acceptance/rejection. This is request-side validation only, not response-payload validation.
- **Authentication checks:** When `hasAuth` is enabled, the tool tries missing, malformed, truncated, and expanded bearer tokens, as well as a valid token. It checks whether access is allowed or rejected according to the OpenAPI security declaration. It does not test roles, per-object ownership, or property-level access control.
- **Injection and edge-case probes:** SQL-injection strings are part of string generation; `side_injection` adds command/script-injection and special-file/path-like inputs; `advanced_strings` adds Unicode and symbol cases. These are probes, not exploit verification or comprehensive security scans.
- **Large payload checks:** `large_payloads` adds boundary and large-value cases; `xlarge_payloads` adds a one-megabyte generated payload. These do not measure capacity under concurrent load.
- **Performance checks:** `performance` flags an individual request exceeding the operation's `x-duration` value, or the default 300 ms. It is not a benchmark or load test.

## OWASP relationship and limits

Some probes relate to topics in the [OWASP API Security Top 10 (2023)](https://api-security.owasp.org/editions/2023/en/0x11-t10/) and [OWASP Web Security Testing Guide input-validation tests](https://owasp.github.io/www-project-web-security-testing-guide/v42/4-Web_Application_Security_Testing/07-Input_Validation_Testing/README): SQL injection ([WSTG-INPV-05](https://wstg.owasp.org/v4.2/4-Web_Application_Security_Testing/07-Input_Validation_Testing/05-Testing_for_SQL_Injection/)), command injection ([WSTG-INPV-12](https://wstg.owasp.org/v4.2/4-Web_Application_Security_Testing/07-Input_Validation_Testing/12-Testing_for_Command_Injection/)), and XSS ([WSTG-INPV-01](https://wstg.owasp.org/v4.2/4-Web_Application_Security_Testing/07-Input_Validation_Testing/01-Testing_for_Reflected_Cross_Site_Scripting/)). Auth probes give limited coverage related to API authentication, but do not establish protection against [BOLA (API1)](https://api-security.owasp.org/editions/2023/en/0xa1-broken-object-level-authorization/) or [broken function-level authorization (API5)](https://api-security.owasp.org/editions/2023/en/0xa5-broken-function-level-authorization/). Large-payload probes are not sufficient to assess [unrestricted resource consumption (API4)](https://api-security.owasp.org/editions/2023/en/0xa4-unrestricted-resource-consumption/). TrashPanda is not OWASP-certified and does not replace a security assessment.

## Artifacts

REST and error logs are written as `trashpanda-<project>-rest.txt` and `trashpanda-<project>-errors.txt` in the current directory. Failures produce AsciiDoc reports named `trashpanda-<project>-<path>-<counter>.adoc`; the Excel generator exists in code but is not enabled by the report writer. Artifact contents can contain sensitive request and response data.

## Runtime behavior

Operations are discovered from paths and HTTP methods in the parsed OpenAPI document. Request bodies support `application/json`; operations whose body declares only other media types are rejected during discovery. Authentication supports HTTP bearer schemes; other declared security schemes are rejected. Query arrays and objects follow OpenAPI `style` and `explode` settings for supported styles. Response checks recognize exact codes, `2XX`/`4XX`/`5XX` ranges, and `default`. The tool executes generated requests sequentially. When `performance` is selected, it uses a default per-operation threshold of 300 ms unless an `x-duration` extension is present. Token refresh occurs during execution. The CLI exits nonzero when checks fail.
