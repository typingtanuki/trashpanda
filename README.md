# TrashPanda

```text
    _      _
   | \    / |
   |^ \__/ ^|
  / ###  ### \    .-. .-. .-. .-. . . .-. .-. . . .-. .-. 
 /## o ## o ##\    |  |(  |-| `-. |-| |-' |-| |\| |  )|-| 
/ ############ \   '  ' ' ` ' `-' ' ` '   ` ' ' ` `-' ` ' 
 \__        __/
    \__/\__/
       ##
```

## Test what your API promises

TrashPanda is an interactive command-line tool for API contract testing. It reads OpenAPI/Swagger descriptions or GraphQL schemas, generates valid and invalid requests, runs selected checks against the configured service, and reports differences between expected and observed behavior. It helps teams exercise documented behavior and input validation without hand-writing every case.

TrashPanda sends real requests. Use it only with APIs you own or are explicitly authorized to test. Run state-changing REST and GraphQL tests only against isolated, disposable environments with synthetic data.

## Features

- Generate REST requests from OpenAPI/Swagger and GraphQL operations from local SDL or explicitly enabled endpoint introspection.
- Exercise schema-conforming values and selected invalid values, including required/optional and boundary cases.
- Check documented REST statuses, content types, response schemas, headers and method behavior. GraphQL checks treat GraphQL errors as failures even when HTTP returns 200.
- Select suites, include or skip operations, and run interactively or from JSON configuration.
- Write detailed failure reports and request/error logs for investigation.

REST request bodies must use JSON. GraphQL Query and Mutation operations are supported; subscriptions are not. TrashPanda also supports SOAP WSDL 1.1 and Postman Collection v2.1; see the [protocol reference](docs/reference/tests/protocol-support.md) for boundaries.

## Quick start: local REST mock

This example uses the repository's disposable mock service, not a public API. Open two terminals from the repository checkout.

Terminal 1:

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm mock
```

The mock listens on `http://127.0.0.1:4317`; its contract is `mock/openapi.yaml`. Terminal 2, also from the checkout:

```sh
pnpm trash
```

At the prompts, choose `REST (OpenAPI/Swagger)`, enter `mock/openapi.yaml` and `http://127.0.0.1:4317`, answer `no` to `Has auth ?`, enter `/health` at `APIs to match`, and select `API statuses` in `Select tests suites`. Confirm `Start ?`. The suite checks documented status behavior for the selected operation, and the final summary prints API, test and failure counts. Stop the mock with Ctrl-C.

For an example mismatch, the local mock's `/undocumented-status` route documents 200 but returns 202; select only that path at `APIs to match` to see an assertion failure. Failure reports are AsciiDoc (`.adoc`) files, and REST/error logs are `.txt` files in the current working directory. Names begin `trashpanda-<project>-<run-id>`; the run ID distinguishes artifacts across runs. Artifacts can contain request and response data; protect and remove them appropriately. See [mock routes and deliberate contract violations](mock/README.md).

## How contract checks work

The schema supplies operations, request constraints, and (for REST) response expectations. TrashPanda generates requests that conform to those constraints and selected counterexamples that violate them, then evaluates the selected checks against actual responses. A valid request that violates a documented expectation is a contract mismatch; an invalid request accepted contrary to expected validation is also a mismatch. GraphQL errors count as failures for valid operations even with HTTP 200. Failures can also come from transport or setup issues, so inspect the report and request/error logs before attributing a defect.

A mismatch is not proof of a security vulnerability: the implementation, specification, fixture, authentication, or test assumptions may be responsible. Passing checks do not establish complete behavior, security, authorization, or input coverage. Generated values may not satisfy application-specific prerequisites or business rules, and the tool does not verify database state or side effects.

## Configuration and reports

Interactive setup is the simplest start. To load a JSON configuration:

```sh
pnpm trash -- --config path/to/config.json
```

Configuration sets the protocol, schema or collection, target URL, selected suites, and optional operation filters and authentication settings. `match` includes matching REST path or GraphQL operation-name substrings; `skip` excludes matches, and positional arguments after `--config` also filter by substring. These are scope controls, not authorization or safety boundaries. A config reproduces setup values, not server state or necessarily generated inputs. See the [configuration reference](docs/reference/configuration.md) and [command reference](docs/reference/commands.md).

The CLI prints counts and exits nonzero when checks fail. Reports are created for failing operations; REST and error logs are initialized in the working directory. Report details may include request/response data. Authorization headers and configured passwords are redacted from logs, but bodies, URLs, and other details may still be sensitive. Newly saved configurations clear the password, while older configuration files may still contain one. Use scoped test credentials, keep sensitive configuration and artifacts out of version control, and redact before sharing.

## Supported specifications and limits

| API     | Schema and generated operations                                                                  | Request and response behavior                                                                                                                                                      |
| ------- | ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| REST    | OpenAPI/Swagger parsed by Swagger Parser; discovers described paths and methods.                 | JSON request bodies and documented parameters; checks documented statuses, content types, and response schemas. Bearer/JWT and OAuth2-related checks depend on the selected suite. |
| GraphQL | Local SDL or explicitly enabled endpoint introspection; generates Query and Mutation operations. | Schema-typed arguments and input values; expects data for successful operations and treats GraphQL errors as failures, including errors in HTTP 200 responses. No subscriptions.   |

Support depends on the specification and selected suites; not every specification construct or application-specific rule is covered. REST response-contract checks do not apply to GraphQL, and returned GraphQL data is not independently validated against SDL. Consult the [REST checks](docs/reference/checks/rest.md), [GraphQL checks](docs/reference/checks/graphql.md), and [requirements for test generation](docs/reference/requirements.md) for precise coverage.

## Documentation

- [Tutorials](docs/tutorials/index.md) for the first test session.
- [How-to guides](docs/how-to-guides/index.md) for configuration and report review.
- [Reference](docs/reference/index.md) for commands, configuration, suites, and outputs.
- [Explanation](docs/explanation/index.md) for design choices, scope, and safety.

## Development

Requirements: Node.js 24.x (`>=24 <25`) and pnpm 12.15.0. Run commands from the repository checkout; there is no globally installed CLI command. Install, build and run tests with:

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm test
```

`pnpm build` runs Biome checks and TypeScript compilation. `pnpm test` builds and runs the Node test suite, including controlled local mock-service integration tests. `pnpm mock:graphql` starts the GraphQL mock on `127.0.0.1:4318`; `pnpm test:xlarge` runs optional one-megabyte mock payload tests. See [all commands](docs/reference/commands.md) and [project instructions](AGENTS.md).

## License

MIT. See [LICENSE](LICENSE).
