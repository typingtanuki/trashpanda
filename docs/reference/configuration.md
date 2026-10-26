# Configuration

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
