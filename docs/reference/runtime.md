# Runtime behavior

Protocol-specific discovery, request generation, and limitations are covered in the [REST requirements](requirements.md), [GraphQL support](graphql.md), [SOAP guide](tests/soap.md), and [Postman guide](tests/postman.md). GraphQL endpoint schema introspection is supported when explicitly enabled; see the [GraphQL reference](graphql.md).

## Shared behavior

Requests execute sequentially. The `performance` suite uses a default per-operation threshold of 300 ms. Authentication tokens refresh during execution. The CLI exits nonzero when checks fail.
