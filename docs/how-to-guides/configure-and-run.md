# Configure and run checks

1. Build with `pnpm build`, then start with `pnpm trash`.
2. Choose a project name. The tool looks for `trashpanda-<name>.json` in the current directory and offers to load it.
3. Supply the OpenAPI definition and API base URL. Prompts are interactive by default. For an unattended run, `pnpm trash -- --config file.json` loads a validated configuration and skips prompts; there is no environment-variable interface.
4. Choose authentication and test suites, then optionally save the configuration.
5. Review endpoint substring filters before confirming execution (interactive runs only).

Use a separate project name for environments with different endpoints or credentials. New configuration saves are plain JSON but clear the password; enter it when prompted on later runs. An older saved config may still contain a password, so inspect and remove it before sharing or committing.

## Limit the endpoint set

Use the skip and match prompts with semicolon-separated substrings. A nonempty match list allows matching endpoints; skip substrings always exclude endpoints. Positional command arguments are substring matches against paths and replace the configured match list for that invocation, but do not override skips.

## Choose suites carefully

Start with a narrow endpoint set and modest suites. For the meaning and limits of each check—including request validation, authentication probes, status-contract checks, and the checks that require database/service-level tests—see [What the checks cover](../reference/checks.md). Injection-oriented suites can send unusual requests. The opt-in `large_payloads` and `xlarge_payloads` selectors add larger values; `xlarge_payloads` can send a one-megabyte body for eligible string schemas. See the [large-payload guide](../reference/tests/large-payloads.md). Performance checks measure individual response times; they are not a load test or a guarantee of capacity.
