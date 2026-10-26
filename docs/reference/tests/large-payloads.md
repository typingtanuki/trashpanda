# Large payload tests

`large_payloads` generates boundary and larger values; `xlarge_payloads` includes a generated one-megabyte payload. They check that larger inputs are handled without unexpected errors and exist to exercise size limits and boundary validation.

**OWASP mapping:** Limited relevance to API4:2023 (Unrestricted Resource Consumption). They are sequential requests, not concurrency or capacity tests, and cannot establish resilience to resource exhaustion.
