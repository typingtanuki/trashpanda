# Configuration

Configuration is prompted interactively and optionally saved as `trashpanda-<project>.json` in the current directory. GraphQL schemas can be loaded from local SDL or, when explicitly enabled, imported from endpoint introspection.

| Field                           | Meaning                                                                                                                                                                                                                     |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `protocol`                      | `rest` (default for older configs) or `graphql`.                                                                                                                                                                            |
| `swagger`                       | REST OpenAPI/Swagger source, local path or URL.                                                                                                                                                                             |
| `schema`                        | Local GraphQL SDL file path when `protocol` is `graphql` and `introspectSchema` is false.                                                                                                                                   |
| `introspectSchema`              | Set to `true` to import the schema from the configured GraphQL endpoint.                                                                                                                                                    |
| `api`                           | REST base URL or GraphQL HTTP endpoint URL.                                                                                                                                                                                 |
| `hasAuth`                       | Whether to obtain and use an authentication token.                                                                                                                                                                          |
| `user`, `password`              | Login credentials. Blank input reuses a password only from a loaded legacy config.                                                                                                                                          |
| `loginEndpoint`, `loginPayload` | Login request endpoint and payload.                                                                                                                                                                                         |
| `skip`                          | REST path or GraphQL operation-name substrings to exclude.                                                                                                                                                                  |
| `match`                         | When nonempty, REST path or GraphQL operation-name substrings to include.                                                                                                                                                   |
| `suites`                        | Selected test-suite identifiers, including opt-in `graphql_resource_exhaustion`, `graphql_batching`, `graphql_schema_discovery`, `graphql_authorization`, `graphql_mutation_safety`, and `graphql_injection_errors` probes. |

`rest_injection_errors` adds bounded SQL, NoSQL, template, and harmless command-marker values to generated REST string cases. Recognizable backend error signatures are reported as informational heuristics, not proof of execution. These checks send API requests only; they do not launch a browser.

`graphqlMutationsEnabled` must be set to `true` to enable state-changing GraphQL mutation checks. `graphqlMutationProbes` provides each mutation query, a read-only `verifyQuery` and expected `allow`/`reject` result; its state is compared before and after the mutation. Mutations run once and are not rolled back, so use only a disposable test environment. `graphqlAuthorizationProbes` configures caller-authored, schema-validated read-only queries for `graphql_authorization`. Each probe has a `name`, `query`, optional `variables`, an `identity` (`anonymous` or `configured`), and `expected` (`allow` or `reject`). The suite requires `hasAuth: true`; it supports anonymous and the single configured login identity, not arbitrary roles. Probes are limited to one query, 16 KiB, depth 16, 100 fields, and 20 aliases. Example:

```json
{
	"name": "anonymous cannot read a profile",
	"query": "query($id: ID!) { profile(id: $id) { id } }",
	"variables": { "id": "2" },
	"identity": "anonymous",
	"expected": "reject"
}
```

`rest_authorization` runs caller-defined probes for the two identities prompted during setup. `path` must match an OpenAPI path; `pathParameters`, `query`, and `body` supply the request data. Each identity has an explicit expected result:

```json
{
	"suites": ["rest_authorization"],
	"restAuthorizationProbes": [
		{
			"name": "other user cannot read owner record",
			"path": "/records/{recordId}",
			"method": "GET",
			"pathParameters": { "recordId": "17" },
			"query": { "view": "summary" },
			"expectedUserA": "allow",
			"expectedUserB": "reject"
		}
	]
}
```

Credentials are prompted at setup/run time and are not saved in JSON. Only GET, HEAD, and OPTIONS run without additional approval. Non-read-only methods require `"restAuthorizationMutationsEnabled": true` and setup confirmation; successful writes are not rolled back.

For a mutation-suite probe, provide both operations and explicitly enable it:

```json
{
	"graphqlMutationsEnabled": true,
	"graphqlMutationProbes": [
		{
			"name": "increment isolated counter",
			"query": "mutation { incrementCounter }",
			"verifyQuery": "query { counter }",
			"identity": "configured",
			"expected": "allow"
		}
	]
}
```

Successful mutations may persist after the run. The tool does not infer cleanup or rollback behavior.

Saved JSON is plain text, but newly saved configurations clear the password. Older config files may still contain a password; inspect and remove it before sharing or committing. A blank password prompt can reuse a password from a loaded legacy config.
