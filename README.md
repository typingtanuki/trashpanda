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

TrashPanda is an interactive TypeScript command-line tool for testing REST APIs from OpenAPI/Swagger and GraphQL APIs from local SDL schemas or explicitly enabled endpoint introspection. It generates valid and invalid requests, runs them against the service, and writes reports when checks fail. Use it only against APIs you own or are authorized to test.

## Documentation map

- [Documentation home](docs/index.md): browse the guides by reader need.
- [Tutorial](docs/tutorials/index.md): run your first test session.
- [How-to guides](docs/how-to-guides/index.md): configure runs and interpret reports.
- [Reference](docs/reference/index.md): configuration, suites, outputs, and command behavior.
- [Explanation](docs/explanation/index.md): understand the design and its limits.

## Requirements and build

Requires Node.js 24.x and pnpm 12.15.0; the manifest declares the Node.js range and pins pnpm. Other requirements: either an OpenAPI/Swagger description for REST or a GraphQL SDL schema (local or imported via endpoint introspection), and a reachable HTTP or HTTPS API endpoint. GraphQL support generates Query/Mutation operations; subscriptions are not supported yet. GraphQL mutation tests can change server state, so use an isolated test environment. REST request bodies use JSON, and HTTP bearer authentication is supported. Install dependencies and build:

```sh
pnpm install --frozen-lockfile
pnpm build
```

The build runs Biome checks (lint and formatting) followed by TypeScript compilation. Start the CLI with:

```sh
pnpm trash
```

The command starts from `dist/trashpanda.js`; therefore build before running it. Run `pnpm trash -- --config path/to/config.json` to use a JSON configuration instead of interactive prompts. Remaining positional arguments filter endpoint paths by substring; configured `skip` patterns still exclude matching endpoints.
