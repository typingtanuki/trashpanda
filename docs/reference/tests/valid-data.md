# Valid data tests

Send generated schema-conforming examples and check they are accepted. These checks catch APIs that reject documented valid inputs and establish a baseline for other probes. The `large_payloads` and `xlarge_payloads` selectors currently do not add large-value cases; see the [large-payload guide](large-payloads.md).

**OWASP mapping:** No direct Top 10 vulnerability mapping. Correct input handling can support validation but does not prove security.
