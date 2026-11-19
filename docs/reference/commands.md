# Commands

| Command             | Behavior                                                                                |
| ------------------- | --------------------------------------------------------------------------------------- |
| `pnpm install`      | Install dependencies.                                                                   |
| `pnpm build`        | Run lint, then compile TypeScript.                                                      |
| `pnpm lint`         | Run `biome check .`.                                                                    |
| `pnpm lint-fix`     | Apply Biome fixes and formatting changes with `biome check . --write`.                  |
| `pnpm trash`        | Run the built CLI; `pnpm trash -- --config file.json` loads a config non-interactively. |
| `pnpm test`         | Build and run unit plus mock-server integration tests.                                  |
| `pnpm mock`         | Start the local REST mock API on `127.0.0.1:4317` (override with `PORT`).               |
| `pnpm mock:graphql` | Start the local GraphQL mock API on `127.0.0.1:4318` (override with `PORT`).            |
| `pnpm test:xlarge`  | Build and run optional one-megabyte mock payload tests for REST and GraphQL.            |

The CLI is interactive by default. `pnpm trash -- --config file.json` skips project setup prompts; suites that require credentials can still prompt, so this is not guaranteed unattended mode. Additional positional arguments filter REST paths or GraphQL operation names by substring.
