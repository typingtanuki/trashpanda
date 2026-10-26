# Large payload tests

`large_payloads` adds 10,000-character string cases and numeric extremes to generated REST body/parameter values and GraphQL variables. `xlarge_payloads` adds 1,000,000-character strings to REST request bodies or GraphQL variables when their schemas accept them. GraphQL generated request bodies are capped at 20 MB. These opt-in probes can create substantial requests; `pnpm test:xlarge` runs mock-server regressions that verify one-megabyte strings are actually sent over both protocols.

These are sequential request probes, not concurrency or capacity tests, and cannot establish resilience to resource exhaustion.

**OWASP mapping:** Limited relevance to [API4:2023 (Unrestricted Resource Consumption)](https://api-security.owasp.org/editions/2023/en/0xa4-unrestricted-resource-consumption/); they do not constitute a full assessment.
