# Configure and run checks

1. Build with `pnpm build`, then start with `pnpm trash`.
2. Choose a project name. The tool looks for `trashpanda-<name>.json` in the current directory and offers to load it.
3. Choose REST or GraphQL. Supply an OpenAPI definition for REST, or choose local SDL or endpoint introspection for GraphQL, plus the running API endpoint URL. Config-file mode, `pnpm trash -- --config file.json`, loads a validated configuration and skips project setup prompts. Suites that require credentials may still prompt, so a terminal is needed when those prompts apply; there is no environment-variable interface.
4. Choose authentication and test suites, then optionally save the configuration.
5. Review endpoint substring filters before confirming execution (interactive runs only).

A GraphQL config uses `"protocol": "graphql"` and either `"schema": "./schema.graphql"` or `"introspectSchema": true`; a REST config can omit `protocol` or set it to `"rest"` and uses `swagger`. See the [GraphQL reference](../reference/graphql.md) for supported GraphQL checks and limits. Use a separate project name for environments with different endpoints or credentials. New configuration saves are plain JSON but clear the password; enter it when prompted on later runs. An older saved config may still contain a password, so inspect and remove it before sharing or committing.

## Limit the endpoint set

Use the skip and match prompts with semicolon-separated substrings. A nonempty match list allows matching endpoints; skip substrings always exclude endpoints. Positional command arguments are substring matches against paths and replace the configured match list for that invocation, but do not override skips.

## Choose suites carefully

Start with a narrow endpoint set and modest suites. For protocol-specific check scope—including which REST checks do not apply to GraphQL—see the [check coverage overview](../reference/checks.md), [REST checks](../reference/checks/rest.md), and [GraphQL checks](../reference/checks/graphql.md). Injection-oriented suites can send unusual requests. The opt-in `large_payloads` and `xlarge_payloads` selectors add larger REST values or GraphQL variables. See the [large-payload guide](../reference/tests/large-payloads.md). Performance checks measure individual response times; they are not a load test or a guarantee of capacity.
