# Framework and cloud response fingerprints

The opt-in `rest_platform_fingerprints` suite examines response headers from normal schema-generated REST requests. It recognizes `X-Powered-By: Express`, ASP.NET version headers, Drupal generator/cache headers, AWS API Gateway request IDs, and Azure API Management request IDs. A match is an informational platform hint, not proof of the origin framework or a vulnerability; intermediaries may add, remove, or spoof these headers.

The suite sends no additional requests and does not exploit platform-specific CVEs, query cloud metadata services, enumerate platform endpoints, or attempt credentials. Those checks are not safely inferable from generic OpenAPI operations; see [protocol support](protocol-support.md) and [misconfiguration observations](misconfiguration.md).
