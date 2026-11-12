# REST rate-limit checks

The opt-in `rest_rate_limits` suite sends a sequential, bounded burst to each selected OpenAPI operation. The default budget is five requests per operation; `restRateLimitRequests` accepts 2–20. Requests stop at the first HTTP 429, so the configured value is a maximum, not a request count guarantee.

By default only GET, HEAD, and OPTIONS are probed. Other methods are omitted unless `restRateLimitMutationsEnabled` is `true`; repeated state-changing requests can alter target data. Interactive setup asks separately before enabling them.

Every response status is recorded. HTTP 429 is an observation, not an automatic failure. Absence of 429 is also not a failure unless `restRateLimitExpect429` is `true`, which makes 429 required within the configured budget. Transport errors, 5xx responses, and unexpected non-2xx responses fail the probe.

The observation records each request status and received `Retry-After`, `RateLimit-Limit`, `RateLimit-Remaining`, `RateLimit-Reset`, `RateLimit-Policy`, and common `X-RateLimit-*` header values. `Retry-After` seconds and HTTP-date forms are interpreted as a wait duration; raw header values are preserved in the report. The standardized `RateLimit-Reset` delta is interpreted in seconds; legacy `X-RateLimit-Reset` values are reported raw because conventions differ.
