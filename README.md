# TrashPanda

TrashPanda is an interactive TypeScript command-line tool for testing a running REST API against an OpenAPI/Swagger description. It generates valid and invalid requests, runs them against the service, and writes reports when checks fail. Use it only against APIs you own or are authorized to test.

## Documentation map

- [Tutorial](docs/tutorial.md): run your first test session.
- [How-to guides](docs/how-to/): configure auth, select endpoints, and interpret reports.
- [Reference](docs/reference.md): configuration, suites, outputs, and command behavior.
- [Explanation](docs/explanation.md): how the tool models and executes tests, and its limits.

## Requirements and build

Requires Node.js and pnpm. Install dependencies and build:

```sh
pnpm install
pnpm build
```

The build runs Biome's recommended lint rules and TypeScript compilation. Start the CLI with:

```sh
pnpm trash
```

The command starts from `dist/trashpanda.js`; therefore build before running it. There are no command-line flags documented by this project; positional arguments supplied to the command are used as endpoint-name substring filters.
