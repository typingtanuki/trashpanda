# GraphQL check coverage

GraphQL checks use local SDL or explicitly enabled endpoint introspection to obtain a schema, generate operations from Query and Mutation fields, and send variables to the configured GraphQL HTTP endpoint. This page describes only GraphQL behavior; see [REST check coverage](rest.md) for HTTP/OpenAPI-specific suites.

| Check                         | GraphQL behavior                                                                                                                                                                                                                      |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Valid data                    | Generate schema-typed arguments and input objects and fail on GraphQL errors, including errors returned with HTTP 200.                                                                                                                |
| Invalid data                  | Send incompatible variable values and unknown fields; a GraphQL error (or HTTP 4xx rejection) is expected.                                                                                                                            |
| Authentication                | Use configured bearer authentication. Missing/invalid-token probes run for Query operations, not mutations.                                                                                                                           |
| Malformed requests            | When selected, send malformed JSON and a malformed GraphQL document.                                                                                                                                                                  |
| Injection and special strings | Use the existing `side_injection` and `advanced_strings` values in generated GraphQL string variables.                                                                                                                                |
| Large payloads                | `large_payloads` and `xlarge_payloads` add 10,000- and 1,000,000-character values where input types permit them; generated request bodies are capped at 20 MB.                                                                        |
| Performance                   | Compare individual operation duration with the default 300 ms threshold.                                                                                                                                                              |
| Query resource exhaustion     | When `graphql_resource_exhaustion` is selected, send Query-only nested selections up to depth 8 and amount arguments set to 1001 where supported; rejection is expected. These bounded thresholds are not an API-specific cost model. |
| Response checks               | Require a `data` field for successful requests and accept `application/json` or `application/graphql-response+json`; GraphQL `errors` fail valid operations regardless of HTTP 200.                                                   |

## GraphQL-specific opt-in suites

- `graphql_resource_exhaustion`: query-only depth-8 selections and amount arguments set to 1001 where SDL supports them; rejection is expected.
- `graphql_batching`: query-only batches of three operations and ten aliases; rejection is expected. Probes never batch credentials or mutations.
- `graphql_schema_discovery`: sends introspection and a near-miss field name, then reports schema visibility/suggestions as informational observations without failing solely because they are enabled.
- `graphql_authorization`: runs explicitly configured, read-only queries anonymously and/or with the configured login identity, checking caller-specified allow/reject expectations. Each query is validated against the imported schema and capped at 16 KiB, depth 16, 100 fields, and 20 aliases; mutations and fragments are refused.
- `graphql_mutation_safety`: requires `graphqlMutationsEnabled: true` plus explicit mutation and state-query probes. It checks that the state query is stable before the mutation, then verifies expected allow/reject behavior against the observed state change. Mutations are executed exactly once; changed state is not rolled back automatically.
- `graphql_injection_errors`: sends SQL-, NoSQL-, command-separator-, and template-like strings through schema-compatible Query variables. It reports recognizable backend error details as informational observations; payload acceptance or the absence of signatures does not prove safety.

These fixed limits are bounded generic probes, not an API-specific query-cost model.

## Not applied to GraphQL

The REST `statuses` contract, OpenAPI response-schema validation, REST path/query parameter serialization, declared response-header checks, HEAD/OPTIONS and method checks, and REST redirect checks are not run for GraphQL. SDL does not declare these HTTP contracts, and GraphQL errors may legitimately use HTTP 200. Returned `data` is not independently validated against SDL beyond errors reported by GraphQL execution.

Subscriptions are not supported yet. Endpoint introspection is available only as an explicit schema-import mode; TrashPanda does not currently report introspection visibility itself as a security finding. Custom scalars are treated as string-like; application-specific scalar formats are not inferred. Mutations may change persistent state, so run only in an authorized, isolated test environment.

## GraphQL-specific security coverage status

These probes are opt-in. The table summarizes current coverage and known limitations; follow-up work is tracked separately in Beads.

| Category                            | Planned tests                                                                                                                                                                                                                                                                                      |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Query resource exhaustion           | Implemented: deep selections and amount arguments. Remaining: wide root selections and bounded response-size/latency observations. Do not treat a single request as proof of denial-of-service risk.                                                                                               |
| Batching and alias abuse            | Implemented: three-operation arrays and ten aliases for Query fields. Never batch credential guesses.                                                                                                                                                                                              |
| Schema discovery                    | Implemented: introspection visibility and near-miss field suggestions are reported as informational observations, not automatic vulnerabilities.                                                                                                                                                   |
| Object and field authorization      | Implemented: caller-supplied read-only queries run anonymously and/or with the single configured login identity, with explicit allow/reject expectations. Include sensitive fields, direct IDs, and relationship/node paths in the queries. Additional roles require separate credentials support. |
| Mutation safety and authorization   | Implemented: stable state reads around explicitly enabled mutations, allow/reject checks, and state-change verification. Remaining: API-specific replay/idempotency and cleanup behavior; successful mutations may leave state changed. Never mutate production by default.                        |
| Backend injection and error leakage | Implemented: bounded SQL/NoSQL/command-separator/template-like values in Query variables and informational detection of common backend error disclosures. Generic errors and non-error responses are inconclusive; deeper resolver/state verification remains API-specific.                        |

See the [GraphQL protocol reference](../graphql.md) for configuration and operation-generation details.
