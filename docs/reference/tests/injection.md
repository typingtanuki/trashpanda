# Injection and special-string tests

Generated strings can include SQL-injection probes; `side_injection` adds command/script-injection and special-file/path-like inputs; `advanced_strings` adds Unicode and symbol edge cases. They exist to expose crashes, unexpected acceptance, or unsafe error handling when unusual input reaches an operation.

**OWASP mapping:** Related to API8 (Security Misconfiguration), and OWASP WSTG input-validation coverage for SQL injection (WSTG-INPV-05), command injection (WSTG-INPV-12), and reflected XSS (WSTG-INPV-01). These are probes, not proof of exploitability or comprehensive scans.
