# GraphQL support

Select `protocol: "graphql"` and either set `schema` to a local GraphQL SDL file or set `introspectSchema: true` to import the schema from the configured HTTP GraphQL endpoint. Introspection import is explicit and sends a GraphQL introspection query before generating tests.

```json
{
	"protocol": "graphql",
	"schema": "./schema.graphql",
	"introspectSchema": false,
	"api": "http://127.0.0.1:4000/graphql",
	"user": "",
	"password": "",
	"hasAuth": false,
	"loginEndpoint": "",
	"loginPayload": "",
	"skip": [],
	"match": [],
	"suites": []
}
```

When `introspectSchema` is enabled, TrashPanda fetches a schema using the endpoint's introspection system; if `hasAuth` is enabled, it obtains the configured bearer token first. The introspection response is capped at 10 MiB. Otherwise, it reads the local SDL file. TrashPanda generates one POST operation for each Query and Mutation root field, supplies generated variables, and selects a bounded set of output fields. Subscription operations are omitted because they require a persistent transport. Positional filters, `match`, and `skip` use names such as `query.profile` and `mutation.echo`.

For GraphQL suite coverage, response/error handling, and checks that do not apply, see [GraphQL check coverage](checks/graphql.md). Built-in scalars, enums, lists, and input objects are mapped to existing generators; custom scalars are treated as string-like and their application-specific formats are not inferred. Mutations may change persistent server state, so run only in an authorized, isolated test environment.
