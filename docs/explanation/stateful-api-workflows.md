# Stateful API workflow testing: feasibility and recommendation

## Feasibility

Stateful workflows are possible, but they are a different test model from the current independent generated requests. Today TrashPanda prepares cases per operation and runs them sequentially without passing response values to later requests. `ApiResponseDetails` retains response text, but no response JSON or workflow context is exposed to test generation.

OpenAPI Links provide a viable starting point: an operation response can link to another operation and supply target parameters using expressions such as `$response.body#/id`. Swagger Parser can parse OpenAPI documents, but TrashPanda would still need to interpret links, resolve target operations, extract values from response bodies, and report failures against the full chain. OpenAPI Links describe transitions; they do not guarantee that the linked operations form a complete scenario or provide cleanup instructions.

## Recommended first scope

1. Add an explicit opt-in workflow suite/config switch. Never run response-linked operations by default.
2. Start with links defined in the OpenAPI document. Support only direct operation IDs/references and a small, tested subset of runtime expressions for request parameters and bodies.
3. Run one workflow at a time, with a fresh per-workflow value context. Do not share values across independent generated tests or parallel runs.
4. Bound execution by a maximum number of linked operations and reject cycles or unresolved links before sending requests. Do not retry state-changing linked requests automatically.
5. Report the source operation, linked operation, extracted values (redacted where sensitive), and the request/response at each step. A failure in an earlier step should stop that workflow only.
6. Require explicit cleanup links or leave cleanup to a disposable test environment. Never infer that a DELETE operation is safe cleanup: it may delete pre-existing or shared user data.

Keep ordinary generated test cases unchanged and independent. Consider user-authored scenario files only if real OpenAPI Link use cases show that links cannot express the needed flow; adding a second workflow language now would create unnecessary configuration and validation surface.

## Safety and test requirements

Stateful tests can create persistent data and can exercise destructive operations. Require authorization, an isolated test tenant/database, and deterministic test data. Cleanup failures must be reported separately and must not hide the original failure. Do not promise rollback or database validation; an HTTP response does not prove the stored state is correct.

Before enabling this outside a development environment, add mock-server integration tests for a create/read/update/delete chain, extracting an ID from a JSON response, missing/null/incorrect response values, link cycles, request failures, and cleanup failure. Assert both the requests sent and resulting mock state. Add a clear opt-in confirmation/safety guard in the CLI and document which operations can mutate data.

## Recommendation

Proceed only as an opt-in feature, using OpenAPI Links for sequencing and response-value mapping. Build response extraction and bounded orchestration first, with a mock server and explicit cleanup tests. Do not implement implicit setup/teardown, broad JSONPath support, parallel workflows, arbitrary scripts, or real database verification in the first version.
