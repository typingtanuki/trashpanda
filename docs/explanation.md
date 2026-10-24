# Explanation

## The four Diátaxis documentation types

This documentation is split into a tutorial (a guided first success), how-to guides (task-oriented instructions), reference (the exact exposed options and behavior), and explanation (the concepts and design behind them).

## How a run works

The entry point in `src/trashpanda.ts` gathers interactive configuration, asks `ApiManager` to parse the API description, filters and discovers operations, and generates test cases from request schemas. The generator layer creates valid and invalid examples for bodies and parameters; selected suites add additional cases. The runner sends those cases to the configured service, records failures, and reports results.

An OpenAPI description is therefore both the discovery input and the source of expected behavior. Incomplete or inaccurate schemas can create misleading checks. Endpoint substring matching is intentionally simple, not a route-expression language.

## Protocol support boundary

The runner consumes generated `Test` cases and calls each case's `ProtocolTestExecutor`, which returns the shared `ApiResponseDetails` result. That executor boundary is the small protocol seam: the runner can schedule and count tests without knowing how a request is encoded or sent. Today, API discovery, case generation, authentication, validation checks, and report commands still assume REST/OpenAPI and HTTP status/body semantics; the executor type alone does not make another protocol supported.

Future support should keep protocol-specific discovery and generation separate while reusing the runner and common result/reporting where their assumptions hold. A GraphQL implementation needs operation/query generation and GraphQL error handling (including errors returned with HTTP 200). A protobuf implementation needs service/method discovery from descriptors, valid and invalid message generation, and gRPC status/metadata handling; it should not force binary messages into REST JSON-body rules. Both should translate their outcomes into the shared result only where the meaning matches, and extend report metadata when protocol details would otherwise be lost. Add protocol selection only when an implementation exists; avoid introducing a registry or generic transport framework in advance.

## Deliberate edge-case behavior

TrashPanda is intended to probe API behavior, including awkward inputs and repeated interactions, rather than to make every generated request behave like a polished client. Path-parameter values are substituted directly into the route without URL-encoding, so reserved characters can change the resulting route. This is intentional for corner-case testing; changing it to encode every value would hide behavior the API may need to handle.

The runner obtains an authentication token separately for each API run and refreshes it during long runs. This can produce repeated login traffic across a large API set. That behavior is intentional as part of exercising the API's authentication flow, not an optimization target by itself.

## Safety and scope

This is an API validation tester, not a passive scanner: it sends requests to a live service. Valid cases may create, update, or delete data; invalid and injection cases may exercise sensitive code paths. Run only with authorization, preferably against isolated test data. Generated request volume is influenced by schema variation and selected suites; large-payload suites can increase it substantially.

The tool's output is diagnostic. A test's expected result is inferred from the API description and implementation rules, so investigate failures in context. Performance results are observations from individual requests, not statistically rigorous benchmarking.
