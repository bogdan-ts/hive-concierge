# Repository instructions

- Keep all code, comments, test names and documentation in English. SQL keywords must be lowercase.
- Use strict TypeScript, Fastify, pg and parameterized SQL. Do not introduce an ORM or generic repository layer.
- Agentplace interprets user requests; the backend and PostgreSQL own business invariants.
- Availability is a snapshot, never a hold or a guarantee of future booking success.
- Preserve half-open timestamptz ranges and the PostgreSQL exclusion constraint. Never replace it with a check-then-insert flow.
- Future confirmation accepts an intent ID only; obtain session binding from trusted transport context. Tool-call IDs are not durable idempotency keys. An LLM invocation is not proof of customer authorization.
- Do not log credentials, request bodies, session identifiers or raw database errors.
- Never edit an applied migration. Add a versioned migration; the runner checks checksums.
- Keep seeds additive and repeatable. Never reset a user's database automatically.
- Run `pnpm check` and `pnpm test:integration` before declaring the slice complete. Integration tests use disposable PostgreSQL containers, never the developer database.
- Add regression tests for behavioral changes. Do not weaken assertions or skip tests to make a change pass.
- Before substantial changes, inspect existing behavior, define acceptance criteria and keep scope focused.
- Definition of done: implemented behavior, matching API contract, passing relevant checks, reviewed diff, honest execution record and documented blockers.
