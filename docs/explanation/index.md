# Explanation

These pages explain how TrashPanda is designed, where its checks stop, and why particular boundaries exist. For exact settings and current check behavior, use the [reference](../reference/index.md).

## How a run works

`src/trashpanda.ts` gathers configuration and dispatches to the REST `ApiManager` or GraphQL manager to parse the selected schema, discover operations, and generate cases. The runner sends those cases to the configured service, records failures, and reports results. OpenAPI or GraphQL SDL is the source of operation and input behavior; incomplete or inaccurate schemas can therefore produce misleading checks. Endpoint/operation matching is intentionally simple substring matching, not a route-expression language.

## Protocol support boundary

The runner consumes generated `Test` cases and calls each case's `ProtocolTestExecutor`, which returns the shared `ApiResponseDetails` result. That boundary lets it schedule and count tests without knowing how a request is encoded or sent; protocol-specific discovery, case generation, and response interpretation remain separate.

REST uses OpenAPI paths and HTTP status/body contracts. GraphQL imports local SDL, generates Query/Mutation operations and variables, and treats GraphQL errors as failures even when the HTTP status is 200. It reuses the runner and response reporting but does not apply REST status, path/query, or method contracts. Endpoint introspection is an explicit schema-import option; subscriptions are not supported yet. Protobuf remains future work and needs descriptor-based service discovery, message generation, and gRPC status/metadata handling; its messages should not be forced into REST JSON-body rules.

## What HTTP checks cannot establish

TrashPanda is not a general API design review. It does not establish whether route design or business rules are sound, inspect databases, or verify persisted data, transaction behavior, referential integrity, or side effects. Those need service-level tests that can observe the relevant state. A successful HTTP response does not prove that data was saved correctly.

Authentication probes do not establish authorization across users, roles, records, or properties, so they cannot prove protection against BOLA or broken function/property-level authorization. Injection strings are inputs only; TrashPanda does not prove that they executed or that their effects were safely handled. Individual request timings are observations, not statistically rigorous benchmarks or measures of concurrent capacity.

For stateful REST workflows, see the [feasibility and safety recommendation](stateful-api-workflows.md). For possible rate-limit/resource-use checks, see the [bounded probe recommendation](rate-limit-resource-checks.md).

## Safety

TrashPanda actively sends requests to a live service; it is not a passive scanner. Valid cases may create, update, or delete data, while invalid and injection cases may exercise sensitive paths. Run only with authorization, preferably against isolated test data. Treat generated reports as sensitive because request and response data may contain personal or secret values.
