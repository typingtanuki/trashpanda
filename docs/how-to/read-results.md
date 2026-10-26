# Read results and protect artifacts

The progress display counts APIs, tests, and failures. The final summary reports those totals. A failed operation produces a report via the report generators, and the CLI also initializes `<project>-rest` and `<project>-errors` logs in the working directory.

Use the REST log to inspect requests and responses and the error log to inspect failure details. Authorization headers and configured passwords are redacted in these logs, but request and response bodies, URLs, and other diagnostic data may still contain secrets or personal data. Treat artifacts as sensitive: do not publish them, limit filesystem permissions, redact before sharing, and delete them when no longer needed. Old saved configuration files may still contain a plain-text password.

A failure means the observed response did not meet the generated check's expectation; inspect the specific generated case and API contract before treating it as a product defect. Valid test requests may mutate server state.
