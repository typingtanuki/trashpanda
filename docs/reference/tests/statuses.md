# Status checks (`statuses`)

Checks response codes against the operation's declared exact codes, ranges, or `default`. Many 4xx responses also count as rejection for invalid input. This catches mismatches between documented and observed status behavior; it exists to flag broken or undocumented API responses.

**OWASP mapping:** Indirectly supports API9 (Improper Inventory Management) by checking documented operation contracts. It does not directly detect an OWASP vulnerability or assess API design.
