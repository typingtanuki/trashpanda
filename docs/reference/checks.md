# Check coverage

Checks are protocol-specific. The runner shares scheduling and reporting, but each protocol has its own schema source, request generation, and response interpretation. Use the relevant protocol page for exactly what TrashPanda checks and what it does not:

- [REST checks](checks/rest.md)
- [GraphQL checks](checks/graphql.md)

These pages are intentionally separate so future protocol support can document its own suite without implying REST or GraphQL behavior applies to it.

## Shared limits

TrashPanda sends requests; it does not review API architecture, inspect a database, verify persisted state or transactions, or prove that injection strings were safely handled. A successful response does not prove database correctness. Add service-level integration tests for database constraints, ownership/isolation, side effects, and business invariants.
