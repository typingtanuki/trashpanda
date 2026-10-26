# Configuration

Configuration is prompted interactively and optionally saved as `trashpanda-<project>.json` in the current directory. GraphQL schemas can be loaded from local SDL or, when explicitly enabled, imported from endpoint introspection.

| Field                           | Meaning                                                                                                                                     |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `protocol`                      | `rest` (default for older configs) or `graphql`.                                                                                            |
| `swagger`                       | REST OpenAPI/Swagger source, local path or URL.                                                                                             |
| `schema`                        | Local GraphQL SDL file path when `protocol` is `graphql` and `introspectSchema` is false.                                                   |
| `introspectSchema`              | Set to `true` to import the schema from the configured GraphQL endpoint.                                                                    |
| `api`                           | REST base URL or GraphQL HTTP endpoint URL.                                                                                                 |
| `hasAuth`                       | Whether to obtain and use an authentication token.                                                                                          |
| `user`, `password`              | Login credentials. Blank input reuses a password only from a loaded legacy config.                                                          |
| `loginEndpoint`, `loginPayload` | Login request endpoint and payload.                                                                                                         |
| `skip`                          | REST path or GraphQL operation-name substrings to exclude.                                                                                  |
| `match`                         | When nonempty, REST path or GraphQL operation-name substrings to include.                                                                   |
| `suites`                        | Selected test-suite identifiers, including opt-in `graphql_resource_exhaustion`, `graphql_batching`, and `graphql_schema_discovery` probes. |

Saved JSON is plain text, but newly saved configurations clear the password. Older config files may still contain a password; inspect and remove it before sharing or committing. A blank password prompt can reuse a password from a loaded legacy config.
