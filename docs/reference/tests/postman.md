# Postman collection checks

TrashPanda imports Postman Collection v2.1 JSON files as API request cases. Configure `protocol: "postman"`, `postmanCollection` with the collection JSON path, and `api` with the authorized target base URL. Optional `postmanEnvironment` points to a Postman environment JSON file; environment variables override collection variables. The environment file itself is not copied into TrashPanda configuration or reports.

At most 200 requests are imported. Nested folders, raw URL strings/`url.raw`, HTTP methods GET/HEAD/OPTIONS/POST/PUT/PATCH/DELETE, enabled headers, raw bodies, and URL-encoded bodies are supported. Every resolved request must use HTTP(S) and share the configured API URL's origin. Redirects fail closed; requests time out after 10 seconds and response reads stop at 1 MiB.

Postman pre-request/test scripts, collection/folder/request auth objects, unsupported body modes, dynamic variables such as `{{$guid}}`, unresolved variables, and non-v2.1 formats fail explicitly. Use explicit request headers for authorization. Variables marked `type: "secret"` or named with password/secret/token/credential/authorization/API-key terms are redacted in request paths, headers, bodies, response text, response headers, and errors. Secret values remain in memory only while running; use environment files with appropriate filesystem permissions.

TrashPanda executes the imported request as-is. It does not run Postman assertions or generate additional request variations.
