# API protocol support

TrashPanda scans REST APIs described by OpenAPI and GraphQL APIs over HTTP. REST request bodies currently use `application/json`; authentication uses HTTP bearer tokens. The opt-in `rest_jwt_unsigned` suite sends an unsigned `alg: none` JWT only to protected GET, HEAD, and OPTIONS operations. Acceptance of that token is reported as an authentication failure. This is a narrow check; it does not validate JWT signatures, claims, key rotation, or algorithm confusion across signed tokens.

WebSockets and gRPC are not supported transports. HTTP request-smuggling checks are also unsupported: requests go through the Fetch API, which controls framing and does not expose conflicting `Content-Length`/`Transfer-Encoding` construction. The raw malformed-request suite does not simulate HTTP smuggling. Unsupported transports and framing attacks are not emulated through ordinary REST or GraphQL requests.
