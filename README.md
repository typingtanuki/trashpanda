# TrashPanda

```text
    _      _
   | \    / |
   |^ \__/ ^|
  / ###  ### \    .-. .-. .-. .-. . . .-. .-. . . .-. .-. 
 /## o ## o ##\    |  |(  |-| `-. |-| |-' |-| |\| |  )|-| 
/ ############ \   '  ' ' ` ' `-' ' ` '   ` ' ' ` `-' ` ' 
 \__        __/
    \__/\__/
       ##
```

TrashPanda is an interactive TypeScript command-line tool for testing a running REST API against an OpenAPI/Swagger description. It generates valid and invalid requests, runs them against the service, and writes reports when checks fail. Use it only against APIs you own or are authorized to test.

## Documentation map

- [Tutorial](docs/tutorial.md): run your first test session.
- [How-to guides](docs/how-to/): configure auth, select endpoints, and interpret reports.
- [Reference](docs/reference.md): configuration, suites, outputs, and command behavior.
- [Explanation](docs/explanation.md): how the tool models and executes tests, and its limits.

## Requirements and build

Requires Node.js and pnpm, an OpenAPI/Swagger description readable by Swagger Parser, and a reachable HTTP or HTTPS API to test. To generate useful cases, the description must define operations and request schemas for bodies and parameters; vague or missing schemas reduce the generated coverage. Only JSON request bodies and HTTP bearer authentication are supported. Install dependencies and build:

```sh
pnpm install
pnpm build
```

The build runs Biome's recommended lint rules and TypeScript compilation. Start the CLI with:

```sh
pnpm trash
```

The command starts from `dist/trashpanda.js`; therefore build before running it. Run `pnpm trash -- --config path/to/config.json` to use a JSON configuration instead of interactive prompts. Remaining positional arguments filter endpoint paths by substring; configured `skip` patterns still exclude matching endpoints.
