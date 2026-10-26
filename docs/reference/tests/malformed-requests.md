# Malformed request tests (`malformed_requests`)

This opt-in suite adds at most three cases per operation with an `application/json` request body: malformed JSON, a JSON body sent as `text/plain`, and a JSON body containing a lone Unicode surrogate. Requests are sent sequentially with bounded literal payloads; they are not fuzzed or retried. A rejection such as 400, 413, 415, or 422 is accepted for these probes. Unexpected 2xx responses and server failures are reported as failures.

The suite does not attempt arbitrary byte-level encoding corruption, multipart/XML content types, or exhaustive malformed-input fuzzing. Select only endpoints where these probes are authorized and safe; even malformed requests can reach application code.

**OWASP mapping:** Related to OWASP WSTG input-validation testing and API8 (Security Misconfiguration) only where request parsing/validation behavior reflects configuration. This bounded suite does not establish injection safety or comprehensive parser robustness.
