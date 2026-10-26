# Valid data tests

Send generated schema-conforming examples and check they are accepted. For REST these come from OpenAPI request schemas; for GraphQL they come from SDL Query/Mutation fields and input types. These checks catch APIs that reject documented valid inputs and establish a baseline for other probes. The opt-in `large_payloads` and `xlarge_payloads` selectors can add larger REST payloads or GraphQL variables; see the [large-payload guide](large-payloads.md).

**OWASP mapping:** No direct Top 10 vulnerability mapping. Correct input handling can support validation but does not prove security.
