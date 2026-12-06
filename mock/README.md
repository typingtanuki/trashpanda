# Mock API test cases

Start the REST service with `pnpm mock` (default: `http://127.0.0.1:4317`). Its OpenAPI contract is in [`openapi.yaml`](openapi.yaml).

Start the GraphQL service with `pnpm mock:graphql` (default: `http://127.0.0.1:4318`). Its local SDL is in [`schema.graphql`](schema.graphql). `pnpm test` exercises the GraphQL generator against this fixture; set `TRASHPANDA_XLARGE=1` to include the one-megabyte GraphQL variable test.

The exported `createMockGraphQLServer(options)` test fixture also supports toggled security behavior: `maxDepth`, `maxAliases`, `maxListAmount`, `maxBatchSize`, `introspectionEnabled`, `exposeSuggestions`, `requireAuth`, `enforceFieldAuth`, `enforceObjectAuth`, `enforceMutationAuth`, `vulnerableInjection`, `leakErrors`, and `delayMs`. Defaults are permissive and deterministic for normal integration tests. `incrementCounter` and `counter` provide a local stateful mutation/query pair; the mock stores state only in memory. Integration tests cover these modes without sending probes to external services.

## Correct boundary validation

These POST routes accept valid values and reject values outside the documented schema:

- `/number/minimum`, `/number/maximum`, `/number/bounds`
- `/string/minimum`, `/string/maximum`, `/string/bounds`

`/parameters/optional` accepts an omitted `value`; `/parameters/required` rejects an omitted required `value`.

## Deliberate contract violations

These routes intentionally violate their OpenAPI contract so the tester should report failures:

- `/undocumented-status` documents `200` but returns `202`.
- `/parameters/optional-rejected` declares `value` optional but rejects omission.
- `/parameters/required-accepted` declares `value` required but accepts omission.
- `/broken` returns `500` despite documenting `200`.

The E2E test asserts that failures are detected for those routes and not for the correctly implemented boundary and parameter cases.
