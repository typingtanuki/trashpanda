# Status checks (`statuses`)

When selected, checks observed statuses against the operation's declared exact codes, ranges, or `default`, and flags undocumented statuses when the response otherwise passes the request check. Valid-request checks expect 2xx responses (with documented 3xx redirects accepted); invalid-request checks accept 400, 413, 415, and 422 as rejection. Base request handling treats 404 and 409 as non-failing statuses regardless of whether the generated request was valid or invalid; the `statuses` suite may still flag them if undocumented.

**OWASP mapping:** Indirectly supports API9 (Improper Inventory Management) by checking documented operation contracts. It does not directly detect an OWASP vulnerability or assess API design.
