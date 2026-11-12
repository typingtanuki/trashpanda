# Configuration

Configuration is prompted interactively and optionally saved as `trashpanda-<project>.json` in the current directory. GraphQL schemas can be loaded from local SDL or, when explicitly enabled, imported from endpoint introspection.

| Field                           | Meaning                                                                                                                                                                                                                                                   |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `protocol`                      | `rest` (default for older configs), `graphql`, `soap`, or `postman`.                                                                                                                                                                                      |
| `swagger`                       | REST OpenAPI/Swagger source, local path or URL.                                                                                                                                                                                                           |
| `wsdl`                          | SOAP WSDL 1.1 source, local path or HTTP(S) URL.                                                                                                                                                                                                          |
| `soapOperations`                | Explicit `service.port.operation` selectors allowed to run. Required for SOAP; max 20.                                                                                                                                                                    |
| `postmanCollection`             | Path to a Postman Collection v2.1 JSON file.                                                                                                                                                                                                              |
| `postmanEnvironment`            | Optional path to a Postman environment JSON file; secret values are used at runtime but not copied to TrashPanda configuration or reports.                                                                                                                |
| `schema`                        | Local GraphQL SDL file path when `protocol` is `graphql` and `introspectSchema` is false.                                                                                                                                                                 |
| `introspectSchema`              | Set to `true` to import the schema from the configured GraphQL endpoint.                                                                                                                                                                                  |
| `api`                           | REST base URL, GraphQL endpoint, or SOAP/Postman authorized target base URL. Imported SOAP/Postman endpoints must share this URL's origin.                                                                                                                |
| `hasAuth`                       | Whether to obtain and use an authentication token.                                                                                                                                                                                                        |
| `user`, `password`              | Login credentials. Blank input reuses a password only from a loaded legacy config.                                                                                                                                                                        |
| `loginEndpoint`, `loginPayload` | Login request endpoint and payload.                                                                                                                                                                                                                       |
| `skip`                          | REST path or GraphQL operation-name substrings to exclude.                                                                                                                                                                                                |
| `match`                         | When nonempty, REST path or GraphQL operation-name substrings to include.                                                                                                                                                                                 |
| `suites`                        | Selected suite identifiers; opt-in security checks include `rest_file_path`, `rest_authorization`, `rest_roles_scopes`, `rest_rate_limits`, `rest_jwt_unsigned`, `rest_security_posture`, `rest_platform_fingerprints`, `tls_checks`, and GraphQL probes. |

`rest_injection_errors` adds bounded SQL, NoSQL, template, and harmless command-marker values to generated REST string cases. Recognizable backend error signatures are reported as informational heuristics, not proof of execution. These checks send API requests only; they do not launch a browser.

`rest_roles_scopes` compares each identity's declared `roles` and `scopes` with OpenAPI operation-level `x-roles` and OAuth2 `security` requirements. `x-roles` must be an operation-level array of unique role strings; all listed roles are required. OpenAPI security alternatives follow OR semantics, and entries within one requirement follow AND semantics. It probes only GET, HEAD, and OPTIONS. Configure `restRoleScopeIdentities` with at least two `{name, roles, scopes}` identities. Login credentials are prompted per identity and never persisted. The supported extension shape, expected response handling, and limits are documented in [role and scope checks](tests/rest-roles-scopes.md).
`rest_rate_limits` issues a sequential burst of 5 requests per documented operation by default; set `restRateLimitRequests` to 2–20. Only GET, HEAD, and OPTIONS are included unless `restRateLimitMutationsEnabled` is explicitly enabled. A missing 429 is informational unless `restRateLimitExpect429` is true. Responses record 429 status, `Retry-After`, and standard/common rate-limit headers; see [rate-limit checks](tests/rate-limits.md).

`rest_file_path` adds six bounded traversal values to string fields and parameters whose names indicate file or path data. These probes run only for GET, HEAD, and OPTIONS; response signatures are informational and require manual review. Multipart uploads and endpoint enumeration are unsupported; see [file-path checks](tests/file-paths.md).

`rest_security_posture` sends an `Origin` header only on GET, HEAD, and OPTIONS operations and reports CORS, response-header, cache, and cleartext-HTTP observations. These do not confirm a vulnerability; details and exclusions are in [misconfiguration observations](tests/misconfiguration.md).

`tls_checks` makes one direct TLS connection to the configured `api` endpoint and records certificate identity/validity/trust plus negotiated protocol/cipher. HTTP endpoints and connection failures are reported explicitly; see [TLS posture checks](tests/tls.md).

`rest_platform_fingerprints` reports matches from response-header signatures without sending extra requests. These are informational hints; see [framework/cloud fingerprint limits](tests/platform-fingerprints.md).

Protocol boundaries and unsupported WebSocket, gRPC, and HTTP request-smuggling checks are documented in [API protocol support](tests/protocol-support.md).

SOAP configuration requires explicit operation selection because valid SOAP requests can mutate state. It generates one valid and one malformed-envelope probe per selected operation. See [SOAP API checks](tests/soap.md) for selector format, limits, and endpoint restrictions.

Postman requests execute only their imported API request; scripts and dynamic variables are rejected rather than emulated. Use a protected environment JSON file for secrets. See [Postman collection checks](tests/postman.md).

Passive traffic analysis, HAR import, content crawling, and browser discovery are out of scope; see the [passive-analysis decision](tests/passive-analysis.md).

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
