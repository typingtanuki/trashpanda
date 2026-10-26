# Performance tests (`performance`)

Measure each request duration and flag a request exceeding its operation's `x-duration`, or the 300 ms default. This exists to identify individual slow responses against an explicit threshold.

**OWASP mapping:** Limited relationship to API4:2023 (Unrestricted Resource Consumption); it may reveal slow endpoints but is not a benchmark, load test, or denial-of-service assessment.
