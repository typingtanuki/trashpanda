# Injection and special-string tests

`rest_injection_errors` is opt-in. It adds bounded SQL boolean, NoSQL operator, template-arithmetic, and harmless command-marker values to generated REST string cases. `side_injection` separately enables its existing script and special-file inputs; `advanced_strings` adds Unicode and symbol edge cases.

When an API response to a categorized injection value contains a recognizable backend error signature, TrashPanda reports an informational heuristic. It does not prove that a payload executed or that an endpoint is exploitable. These checks inspect API responses only; no browser is launched. XML bodies are not supported, so XXE is not tested.

**OWASP mapping:** Related to WSTG input-validation coverage for SQL injection (WSTG-INPV-05) and command injection (WSTG-INPV-12). These are bounded probes, not comprehensive vulnerability detection.
