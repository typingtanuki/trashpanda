# REST check coverage

REST checks discover paths and methods from OpenAPI and generate HTTP requests from documented bodies and parameters. These REST-specific behaviors are not implied for GraphQL or other protocols.

| Check                         | REST behavior                                                                               | Details                                                                                        |
| ----------------------------- | ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Valid and invalid data        | Generate schema-conforming and schema-violating bodies/parameters.                          | [Valid data](../tests/valid-data.md), [invalid data](../tests/invalid-data.md)                 |
| Status and response contracts | Check documented HTTP statuses, content types, and response schemas.                        | [Status checks](../tests/statuses.md), [response contracts](../tests/response-contracts.md)    |
| Headers and methods           | Check declared response headers, redirects, HEAD/OPTIONS behavior, and method handling.     | [Response headers and method behavior](../tests/methods-headers.md)                            |
| Authentication                | Bearer/JWT checks, two-user authorization, and security-posture observations.               | [Authentication](../tests/authentication.md), [misconfiguration](../tests/misconfiguration.md) |
| Malformed requests            | Send the opt-in bounded raw HTTP request probes.                                            | [Malformed requests](../tests/malformed-requests.md)                                           |
| Injection and special strings | Include selected unusual strings in generated REST values.                                  | [Injection and special strings](../tests/injection.md)                                         |
| File and path inputs          | Exercise bounded traversal values on read-only operations and report disclosure signatures. | [File-path traversal](../tests/file-paths.md)                                                  |
| Large payloads                | Add selected large body and parameter values.                                               | [Large payloads](../tests/large-payloads.md)                                                   |
| Framework and cloud           | Report opt-in framework/platform response-header fingerprints.                              | [Framework/cloud fingerprints](../tests/platform-fingerprints.md)                              |
| Performance                   | Compare individual request duration with the configured/default threshold.                  | [Performance](../tests/performance.md)                                                         |
| Rate limiting                 | Issue a bounded request burst and record HTTP 429 plus rate-limit metadata.                 | [Rate-limit checks](../tests/rate-limits.md)                                                   |

REST request bodies must use `application/json`; HTTP bearer and OAuth2 authentication are supported for role/scope interpretation. These checks do not establish database state or concurrent capacity.
