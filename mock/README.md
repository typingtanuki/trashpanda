# Mock API test cases

Start the service with `pnpm mock` (default: `http://127.0.0.1:4317`). The OpenAPI contract is in [`openapi.yaml`](openapi.yaml), and `pnpm test` runs generated API tests against the server.

## Correct boundary validation

These POST routes accept valid values and reject values outside the documented schema:

- `/number/minimum`, `/number/maximum`, `/number/bounds`
- `/string/minimum`, `/string/maximum`, `/string/bounds`

`/parameters/optional` accepts an omitted `value`; `/parameters/required` rejects an omitted required `value`.

## Deliberate contract violations

These routes intentionally violate their OpenAPI contract so the tester should report failures:

- `/undocumented-status` documents `200` but returns `202`.
- `/parameters/optional-rejected` declares `value` optional but rejects omission.
- `/parameters/required-accepted` declares `value` required but accepts omission.
- `/broken` returns `500` despite documenting `200`.

The E2E test asserts that failures are detected for those routes and not for the correctly implemented boundary and parameter cases.
