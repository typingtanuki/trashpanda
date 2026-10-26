# Response headers and method behavior

TrashPanda inspects response headers declared in OpenAPI: required headers must be present and headers with schemas are validated. The response-contract guide covers Content-Type and response-body checks.

Redirects are observed without following them. A documented 3xx status can pass a valid-request check; 301, 302, 303, 307, and 308 responses require a valid absolute or relative `Location`. The redirected-to operation is not requested automatically.

A 405 response must include `Allow`. When an `Allow` header is present, it must include the methods declared for the path (GET implies HEAD). Successful OPTIONS responses are checked against declared methods when they include `Allow`; omission of `Allow` on OPTIONS is not treated as an error. HEAD responses must not include a response body. Only operations declared in OpenAPI are generated; TrashPanda does not probe every undocumented HTTP verb.
