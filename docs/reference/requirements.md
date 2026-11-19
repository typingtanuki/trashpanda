# Requirements for test generation

TrashPanda supports Node.js 24.x and pnpm 12.15.0, as declared in the root `package.json`. Install the pinned dependencies with `pnpm install --frozen-lockfile`.

REST requires an OpenAPI/Swagger document that Swagger Parser can read and resolve. GraphQL requires a schema with a Query type, supplied as local SDL or imported through explicitly enabled endpoint introspection; subscriptions are not supported yet. Both protocols require a reachable HTTP or HTTPS API endpoint. REST request bodies use `application/json`; HTTP bearer authentication is supported. GraphQL input types drive generated operations and variables. For protocol-specific suite coverage and exclusions, see [REST checks](checks/rest.md) and [GraphQL checks](checks/graphql.md). GraphQL mutations can change server state; use an isolated test environment.
