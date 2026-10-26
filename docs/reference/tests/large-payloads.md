# Large payload tests

`large_payloads` adds 10,000-character string cases and numeric extremes to generated body and parameter cases. Valid payloads are included only when they conform to the schema; oversized strings can also appear in invalid cases when they violate a declared length limit. The runner caps generated tests per operation and limits extra large-body valid cases to ten.

`xlarge_payloads` adds one valid 1,000,000-character ASCII string body when the operation has an unformatted `application/json` string schema that permits that length. It does not create large query/path values or oversized cases for object/array schemas. This is opt-in and sends a megabyte-scale body per applicable operation. `pnpm test:xlarge` runs a mock-server regression test that verifies the generated one-megabyte body is actually sent.

These are sequential request probes, not concurrency or capacity tests, and cannot establish resilience to resource exhaustion.

**OWASP mapping:** Limited relevance to [API4:2023 (Unrestricted Resource Consumption)](https://api-security.owasp.org/editions/2023/en/0xa4-unrestricted-resource-consumption/); they do not constitute a full assessment.
