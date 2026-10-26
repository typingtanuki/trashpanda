# Explanation

These pages explain how TrashPanda is designed, where its checks stop, and why particular boundaries exist. For exact settings and current check behavior, use the [reference](../reference/index.md).

## How a run works

`src/trashpanda.ts` gathers configuration, asks `ApiManager` to parse the API description, filters and discovers operations, and generates cases from request schemas. The runner sends those cases to the configured service, records failures, and reports results. OpenAPI is both the discovery input and the source of expected behavior; incomplete or inaccurate schemas can therefore produce misleading checks. Endpoint matching is intentionally simple substring matching, not a route-expression language.

## Protocol support boundary

The runner consumes generated `Test` cases and calls each case's `ProtocolTestExecutor`, which returns the shared `ApiResponseDetails` result. That boundary lets the runner schedule and count tests without knowing how a request is encoded or sent. It does not by itself make other protocols supported: discovery, case generation, authentication, validation, and reports still assume REST/OpenAPI and HTTP status/body semantics.

Future protocol support should keep protocol-specific discovery and generation separate while reusing the runner and shared reporting only where their assumptions hold. GraphQL needs operation/query generation and GraphQL error handling, including errors returned with HTTP 200. Protobuf needs service/method discovery from descriptors, message generation, and gRPC status/metadata handling. Neither should force its messages into REST JSON-body rules.

## What HTTP checks cannot establish

TrashPanda is not a general API design review. It does not establish whether route design or business rules are sound, inspect databases, or verify persisted data, transaction behavior, referential integrity, or side effects. Those need service-level tests that can observe the relevant state. A successful HTTP response does not prove that data was saved correctly.

Authentication probes do not establish authorization across users, roles, records, or properties, so they cannot prove protection against BOLA or broken function/property-level authorization. Injection strings are inputs only; TrashPanda does not prove that they executed or that their effects were safely handled. Individual request timings are observations, not statistically rigorous benchmarks or measures of concurrent capacity.

For stateful REST workflows, see the [feasibility and safety recommendation](stateful-api-workflows.md). For possible rate-limit/resource-use checks, see the [bounded probe recommendation](rate-limit-resource-checks.md).

## Safety

TrashPanda actively sends requests to a live service; it is not a passive scanner. Valid cases may create, update, or delete data, while invalid and injection cases may exercise sensitive paths. Run only with authorization, preferably against isolated test data. Treat generated reports as sensitive because request and response data may contain personal or secret values.
