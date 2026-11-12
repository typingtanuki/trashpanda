# Passive analysis and endpoint discovery

**Decision:** TrashPanda remains schema-driven; passive traffic capture and content discovery are not part of the current native scan mode. REST operations come from the supplied OpenAPI document. GraphQL operations come from local SDL or explicitly enabled endpoint introspection. `match` and `skip` narrow the schema-derived operation set; they do not crawl for undocumented paths.

TrashPanda does not import HAR/proxy logs, replay captured traffic, crawl rendered applications, or interact with browsers. This avoids introducing capture-file credential handling and replay semantics without a defined, user-authorized API-only contract. Existing tests issue deterministic HTTP requests from the selected API schema. This scope statement is not a claim of passive monitoring or endpoint-discovery coverage.
