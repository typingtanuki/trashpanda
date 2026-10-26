# Response contracts

For each response status with a declared OpenAPI response, TrashPanda matches the exact status, a `2XX`/`4XX`/`5XX` range, or `default`, then checks the returned `Content-Type` against the declared media types. When a response schema is declared, JSON bodies are parsed and validated with Ajv; other media types validate their body as text. Schema `$ref`s are resolved, including recursive references. `nullable`, enums, required properties, compositions, bounds, arrays, and object properties use the validator's JSON Schema behavior.

Malformed JSON, a mismatched declared media type, an invalid body, or a schema that cannot be compiled is reported as a failure. Response statuses not documented by the operation are reported when the `statuses` suite is selected. HEAD and bodyless 204/304 responses are not body-validated. Formats are not asserted; OpenAPI format labels are annotations here.

This checks only the HTTP response contract. It does not prove that data was persisted correctly, validate business semantics, or inspect server/database state. Treat response logs as sensitive because bodies may contain personal or secret data.
