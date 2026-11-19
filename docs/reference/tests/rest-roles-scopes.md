# OpenAPI roles and scopes checks

The opt-in `rest_roles_scopes` suite compares caller-configured identities against authorization metadata in an OpenAPI document. It sends requests only to documented `GET`, `HEAD`, and `OPTIONS` operations; mutating methods are not probed.

`x-roles` is a non-standard extension supported only on an operation, with this shape:

```yaml
paths:
  /reports:
    get:
      x-roles: [report-reader]
```

The value must be an array of unique, non-empty role strings. Every listed role is required (AND). Path-item-level or other shapes are rejected; TrashPanda does not infer role mappings.

OAuth2 operation `security` requirements follow OpenAPI semantics: entries in one requirement are all required, while separate requirements are alternatives. Scopes on one OAuth2 scheme are all required. Operation-level `security` overrides document-level security. Only scopes declared by the selected OAuth2 scheme are supported. HTTP bearer is accepted as authentication but has no role/scope metadata by itself. An operation with no role or OAuth2 scope requirements does not produce an identity comparison.

Configure at least two identities with roles/scopes. Their login credentials are prompted at runtime and stripped from saved configuration:

```json
{
	"protocol": "rest",
	"suites": ["rest_roles_scopes"],
	"restRoleScopeIdentities": [
		{
			"name": "report reader",
			"roles": ["report-reader"],
			"scopes": ["reports:read"]
		},
		{ "name": "basic user", "roles": [], "scopes": [] }
	]
}
```

For an identity expected to be allowed, the operation must return 2xx. An identity missing any required role and/or scope is expected to be denied with 401, 403, or 404. Other responses, including 5xx and transport failures, are reported as mismatches/errors. These are API-level observations; they do not establish that an endpoint's authorization policy matches business intent.
