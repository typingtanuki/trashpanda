# TrashPanda project review

This review covers the build and install path, CLI argument handling, configuration saves, report integrity, and user-facing documentation. Existing Beads were checked for duplicates; this report lists 12 new findings. Beads are the source of truth for work status. No application code was changed.

## P1 — fix first

- **`trashpanda-nll` — The build is blocked by a documentation format error.** `pnpm exec biome check .` exits 1 on the JSON example in [the roles/scopes reference](reference/tests/rest-roles-scopes.md#L20-L29). [`pnpm build`](../package.json#L8-L11) runs lint before compilation, and `pnpm test` runs that build, so neither command can finish on this snapshot. Format the example and restore the normal build and test path.
- **`trashpanda-db0` — The documented CLI command can exit successfully without selecting any APIs.** pnpm 12.15.0 forwards the literal `--` in `pnpm trash -- --config file.json`. [The CLI](../src/trashpanda.ts#L40-L59) removes only `--config` and its value, so [REST selection](../src/api-manager.ts#L320-L329) treats the leftover separator as a path substring instead of applying the configured match behavior. The [CLI test](../tests/cli-e2e.test.cjs#L9-L16) launches Node directly and misses this. Define separator handling and test the documented invocation both with and without a positional filter.

## P2 — correctness and reliability

- **`trashpanda-4sv` — AsciiDoc headings count generated tests instead of failures.** [Report formatting](../src/report/file-reporter.ts#L152-L177) counts `Test` objects in the denominator and increments the numerator for each rendered error. A fixture with two tests and three errors produced `1/2`, `2/2`, and `3/2`. Use the number of rendered errors for the denominator.
- **`trashpanda-18w` — A literal pipe in a report value can corrupt an AsciiDoc table.** [The formatter](../src/report/generator/asciidoc-generator.ts#L131-L159) inserts cell values without escaping the table delimiter. A fixture produced a raw `hello|world` in a cell. Escape the delimiter at the table boundary and verify that rendered plain-text and JSON values stay in their intended columns.
- **`trashpanda-zo4` — Reports from previous runs can look current.** [Text logs are truncated](../src/utils/file-reporter.ts#L24-L29) on startup, while [AsciiDoc is written only when a check fails](../src/trashpanda.ts#L151-L154) and [uses stable filenames](../src/report/file-reporter.ts#L138-L149). A new run with fewer or no failures can leave older AsciiDoc artifacts next to the new logs. Give artifacts explicit run provenance, including runs with no failures, without deleting history.
- **`trashpanda-2cl` — Invalid interactive input can overwrite a usable config.** [Interactive setup](../src/utils/configurator.ts#L929-L976) saves the config and initializes logs before running `parseConfiguration`. A malformed API URL can therefore replace a valid file before validation rejects it. Validate before writing and preserve existing secret stripping on valid saves.
- **`trashpanda-3gq` — Supported Node.js and pnpm versions are unspecified.** The [README](../README.md#L25-L32) names the tools but not versions, and the [manifest](../package.json#L1-L22) declares neither `engines` nor `packageManager`. Locked dependencies are stricter: [Swagger Parser requires Node >=22.19.0](../pnpm-lock.yaml#L79-L81), and [GraphQL excludes some newer majors](../pnpm-lock.yaml#L766-L768). Declare a tested support range and pin pnpm.
- **`trashpanda-4ja` — `ts-pattern` is misclassified as development-only.** It is in [`devDependencies`](../package.json#L34-L42) but is [imported by runtime code](../src/generators/generator-configuration.ts#L1-L22). A prebuilt CLI with production-only dependencies cannot rely on that package being installed. Move it to `dependencies` and verify that the prebuilt CLI loads in a production-only install.
- **`trashpanda-2gv` — No tracked CI pipeline runs the existing checks.** The repository has [a default build and test command](../package.json#L8-L11), but no tracked workflow was found. Run the default suite on a clean checkout with the declared toolchain and frozen lockfile. Keep the optional extra-large suite out of the required check.

## P3 — maintenance and documentation

- **`trashpanda-9tr` — The TypeScript incremental build cache is tracked.** [`tsconfig.json`](../tsconfig.json#L12-L13) enables incremental compilation, and `git ls-files` lists `tsconfig.tsbuildinfo`. The cache already appeared modified before review. Keep incremental compilation but remove its cache from version control and ignore it.
- **`trashpanda-8vm` — Config-file mode is not always prompt-free.** The [command reference](reference/commands.md#L9-L15) and [how-to](how-to-guides/configure-and-run.md#L3-L9) promise unattended execution, but [config-file startup](../src/trashpanda.ts#L45-L52) can still ask for credentials. Document when a terminal is required without changing credential behavior.
- **`trashpanda-312` — The runtime guide contradicts the protocol reference.** The [runtime guide](reference/runtime.md#L3-L7) says endpoint introspection is unsupported, unlike the [GraphQL reference](reference/graphql.md#L1-L3), and describes only two protocols. Refer readers to the maintained protocol references instead of duplicating the feature matrix. The README overview is already tracked separately in `trashpanda-efn`.

## Verification

- `pnpm exec tsc --noEmit --incremental false` passed on Node.js 24.13.0 and pnpm 12.15.0.
- `pnpm exec biome check .` reported one formatting error and three informational diagnostics. The default build and test commands were not run because their lint step is already known to fail.
- An isolated pnpm script confirmed argument forwarding. A synthetic, file-only fixture against the local compiled reporter confirmed the incorrect headings and raw table delimiter. Neither check sent API requests.
