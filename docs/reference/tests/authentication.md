# Authentication tests

With authentication enabled, send missing, malformed, truncated, expanded, and valid bearer tokens. The checks verify access is rejected or allowed in line with the declared security requirement; they exist to catch missing or overly permissive token checks.

**OWASP mapping:** Limited relationship to API2:2023 (Broken Authentication). They do not test BOLA/API1, function-level authorization/API5, roles, or property-level access.
