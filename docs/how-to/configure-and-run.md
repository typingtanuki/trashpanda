# Configure and run checks

1. Build with `pnpm build`, then start with `pnpm trash`.
2. Choose a project name. The tool looks for `trashpanda-<name>.json` in the current directory and offers to load it.
3. Supply the OpenAPI definition and API base URL. The configuration prompt is interactive; this project does not provide a non-interactive flags or environment-variable interface.
4. Choose authentication and test suites, then optionally save the configuration.
5. Review endpoint substring filters before confirming execution.

Use a separate project name for environments with different endpoints or credentials. Saved configuration is plain JSON and may include the password; restrict access to it. Avoid committing it.

## Limit the endpoint set

Use the skip and match prompts with semicolon-separated substrings. A nonempty match list allows matching endpoints; skip substrings exclude endpoints. Positional command arguments are also substring matches against paths and take precedence over the configured match/skip rules.

## Choose suites carefully

Start with a narrow endpoint set and modest suites. Large-payload and injection-oriented suites can send unusual or large requests. Performance checks measure observed response time; they are not a load test or a guarantee of capacity.
