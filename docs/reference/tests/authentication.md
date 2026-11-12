# Authentication and authorization tests

With authentication enabled, send missing, malformed, truncated, expanded, and valid bearer tokens. These checks catch missing or overly permissive token checks.

The opt-in `rest_jwt_unsigned` suite submits an unsigned JWT with `alg: none` to protected GET, HEAD, and OPTIONS operations. If the API accepts it, TrashPanda reports an authentication failure. It does not verify signatures, claims, key rotation, or signed-token algorithm confusion; see [protocol support](protocol-support.md).

The opt-in `rest_authorization` suite executes caller-defined REST probes under two user identities. During setup, enter both users' names, usernames, and passwords; credentials stay in memory and are omitted from saved configuration. Each JSON probe specifies a schema path, method, optional path parameters/query/body, and expected `allow` or `reject` outcome for each identity. TrashPanda accepts 2xx as allowed and 401/403/404 as rejected; other statuses do not satisfy either expectation.

GET, HEAD, and OPTIONS probes are allowed by default. Any other method requires `restAuthorizationMutationsEnabled: true` and an explicit confirmation in the setup flow. Requests may change state; successful writes are not rolled back. Probe definitions are caller-authored because an OpenAPI schema cannot identify which records belong to each user. These checks do not automatically discover BOLA or prove function-level authorization across all routes. They do not implement cookie/session CSRF checks or verify persisted state changes, so mass-assignment probes cannot establish which submitted properties were accepted.

**OWASP mapping:** Limited relationship to API2:2023 (Broken Authentication) and API1:2023 (Broken Object Level Authorization). Existing bearer-token checks alone do not test BOLA, function-level authorization/API5, roles, or property-level access.
