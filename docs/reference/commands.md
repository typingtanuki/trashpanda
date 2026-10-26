# Commands

| Command            | Behavior                                                                                |
| ------------------ | --------------------------------------------------------------------------------------- |
| `pnpm install`     | Install dependencies.                                                                   |
| `pnpm build`       | Run lint, then compile TypeScript.                                                      |
| `pnpm lint`        | Run `biome check .`.                                                                    |
| `pnpm lint-fix`    | Apply Biome fixes and formatting changes with `biome check . --write`.                  |
| `pnpm trash`       | Run the built CLI; `pnpm trash -- --config file.json` loads a config non-interactively. |
| `pnpm test`        | Build and run unit plus mock-server integration tests.                                  |
| `pnpm mock`        | Start the local mock API on `127.0.0.1:4317` (override with `PORT`).                    |
| `pnpm test:xlarge` | Build and run the optional one-megabyte mock payload test.                              |

The CLI is interactive by default. `pnpm trash -- --config file.json` loads a configuration and runs without prompts. Additional positional arguments are endpoint-path substring filters.
