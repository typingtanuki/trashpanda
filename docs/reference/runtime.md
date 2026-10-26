# Runtime behavior

REST operations are discovered from paths and methods in OpenAPI. Request bodies support `application/json`; HTTP bearer auth is supported. Query arrays and objects follow supported OpenAPI `style`/`explode` rules. Response status/content-type/schema and applicable redirect, header, HEAD, and method checks are enforced. Undocumented statuses are flagged when `statuses` is selected.

GraphQL imports local SDL, generates one operation per Query/Mutation root field, and sends it as a JSON POST with variables. Subscriptions and endpoint introspection are not supported. See [GraphQL check coverage](checks/graphql.md) for how GraphQL responses and selected suites are evaluated.

Both protocols execute requests sequentially. The `performance` suite uses a default per-operation threshold of 300 ms. Token refresh occurs during execution. The CLI exits nonzero when checks fail.
