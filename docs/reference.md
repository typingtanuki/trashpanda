# Reference

## Commands

| Command | Behavior |
|---|---|
| `pnpm install` | Install dependencies. |
| `pnpm build` | Run lint, then compile TypeScript with the project build configuration. |
| `pnpm lint` | Run ESLint. |
| `pnpm trash` | Run the built CLI (`dist/trashpanda.js`). |

The CLI is interactive. Additional positional arguments are endpoint-path substring filters. There is no automated test script in `package.json`.

## Configuration

Configuration is prompted interactively and optionally saved as `trashpanda-<project>.json` in the current directory.

| Field | Meaning |
|---|---|
| `swagger` | OpenAPI/Swagger source, local path or URL. |
| `api` | Base URL of the API under test. |
| `hasAuth` | Whether to obtain and use an authentication token. |
| `user`, `password` | Login credentials. Blank password input reuses a saved value. |
| `loginEndpoint`, `loginPayload` | Login request endpoint and payload. |
| `skip` | Endpoint substrings to exclude. |
| `match` | When nonempty, endpoint substrings to include. |
| `suites` | Selected test-suite identifiers. |

The persisted JSON is not an encrypted secret store. Do not commit it or share it without redaction.

## Test suites

Identifiers are `statuses`, `large_payloads`, `xlarge_payloads`, `performance`, `side_injection`, and `advanced_strings`. The interactive labels are API statuses, Large payloads, XLarge payloads, Performance, Side Injection, and Advanced String Tests. Generated cases are derived from OpenAPI schemas and include valid, invalid, body, parameter, and (when enabled) authentication checks.

## Artifacts

REST and error logs use `<project>-rest` and `<project>-errors` names. Failures also trigger generated reports; report formats are implemented by the report subsystem. Artifact contents can be sensitive.

## Runtime behavior

Operations are discovered from paths and HTTP methods in the parsed OpenAPI document. Request bodies support `application/json`; operations whose body declares only other media types are rejected during discovery rather than tested with a misleading JSON request. Responses are judged using documented response codes and validation rules. The tool executes generated requests sequentially per operation flow and uses a default operation duration of 300 unless an `x-duration` extension is present. Token refresh occurs during execution. The CLI exits nonzero when checks fail.
