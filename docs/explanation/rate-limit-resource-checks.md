# Rate-limit and resource-use checks: feasibility and recommendation

## Current capability

TrashPanda currently sends generated requests sequentially. The `performance` suite compares each observed request duration with the OpenAPI `x-duration` threshold (or 300 ms by default); this is not a load test or a server-resource measurement. Response headers are collected, but the runner does not interpret rate-limit headers or model a quota window. Repeated connection retries are transport recovery, not rate-limit testing.

## Safe opt-in design

Treat this as a separate, explicitly selected check, never as part of ordinary test generation. Require an isolated test environment and a user-confirmed, bounded endpoint allowlist. Start with sequential requests only, a small fixed request count per operation, and a configurable pause; do not add concurrency, automatic ramp-up, or unbounded retries. Keep these limits fixed or tightly validated, and stop the probe as soon as the service signals a limit or becomes unhealthy.

Record status and response headers such as `Retry-After` and commonly used rate-limit remaining/reset fields, but do not assume one naming standard. A 429 response can be correct behavior: report whether the API communicated the limit and recovery time rather than treating every 4xx as an application failure. Do not automatically retry a 429; that can defeat the limit and extend the test.

For resource-use probes, use only a small number of explicitly selected payload sizes under a strict request/body cap, and compare individual duration/status behavior. These observations cannot measure CPU, memory, database pressure, or capacity without server-side telemetry and controlled load tooling. Keep any large payload cases separate from the rate-limit probe.

## Preconditions and safeguards

- Run only with written authorization in a sandbox or dedicated test tenant; never target shared production by default.
- Obtain the expected quota/window and applicable header/status contract from the API owner before asserting pass/fail.
- Require endpoint allowlisting and a clear confirmation before sending the first probe.
- Stop on 429, 5xx, connection failures, a configured duration threshold, or an abort signal; surface partial results and do not continue retrying.
- Do not use these checks to claim denial-of-service resistance or estimate user capacity.

## Test requirements and recommendation

Before release, use a deterministic local mock server to test: normal response headers, decreasing remaining count, 429 with/without `Retry-After`, unexpected 5xx/connection failure stopping the run, maximum request count, cancellation, and no retry after 429. Assert exact request counts and headers captured. Test resource-size checks with a strict body-size cap and verify the runner never exceeds it.

Recommendation: implement only a small sequential, opt-in policy-observation probe first. Leave concurrent load testing and server CPU/memory measurement to dedicated load-test tools with server-side telemetry. This is related to [OWASP API4:2023 Unrestricted Resource Consumption](https://api-security.owasp.org/editions/2023/en/0xa4-unrestricted-resource-consumption/), but a bounded probe is not a complete assessment of that risk.
