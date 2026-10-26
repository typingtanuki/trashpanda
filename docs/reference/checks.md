# What the checks cover

TrashPanda sends generated requests and judges results from HTTP status codes, declared response content types and schemas, and observed response times. It does not review API architecture/design, connect to or inspect a database, verify persisted state or transactions, or prove that an injection string was safely handled. A successful HTTP response cannot prove database correctness. Add service-level integration tests for database constraints, ownership/isolation, side effects, and business invariants.

See the guides for [status](tests/statuses.md), [response contracts](tests/response-contracts.md), [valid data](tests/valid-data.md), [invalid data](tests/invalid-data.md), [malformed requests](tests/malformed-requests.md), [authentication](tests/authentication.md), [injection and special strings](tests/injection.md), [large payload](tests/large-payloads.md), and [performance](tests/performance.md) tests.
