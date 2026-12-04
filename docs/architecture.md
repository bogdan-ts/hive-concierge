# Architecture and decisions

A modular monolith: The published Agentplace agent calls the Fastify REST API. Fastify validates with Zod, normalizes timestamps to UTC, and delegates availability queries to the availability module. The pg driver executes parameterized SQL against PostgreSQL. Fastify uses Pino for correlated request logs. Bodies and raw database errors are not logged. Pool connection and statement timeouts bound database failures. Shutdown closes the listener and pool.

## Storage

Locations have explicit IANA timezones and source metadata. Spaces contain capacity, amenity codes and integer hourly reference prices in SGD minor units. One rate per room and one opening window per weekday are enough for this slice; separate amenity and pricing-rule tables add no current behavior. Synthetic business hours are distinct from public business facts.

Reservations hold demo occupancy blocks with half-open `[start, end)` timestamptz ranges. `btree_gist` and a partial exclusion constraint prevent concurrent overlapping confirmed rows per space; cancellation releases occupancy. Adjacent reservations are valid. Availability uses the same range operator, never application-side conflict checks. Starts and ends must be finite with a positive duration at most eight hours. The migration runner serializes with a session advisory lock, applies each version transactionally and verifies checksums on repeat runs. Seeds are a single additive transaction and do not overwrite existing data.

## Next slice: reservation intents (design only)

Add an intent table when implementing quote/confirmation APIs, with immutable ID, trusted session binding, space ID, start/end, guest count, integer total, currency, expiration and pending/confirmed/expired status. Intents do not hold rooms and are excluded from availability queries. Confirmation accepts only the intent ID. Within one transaction lock the intent, verify trusted session ownership and expiry, and either return its existing reservation or insert the reservation and mark confirmed atomically. A unique reservation-to-intent reference gives durable retry identity; catch exclusion SQLSTATE 23P01 as a conflict, rechecking inventory at commit. Do not use a model-provided tool-call ID as an idempotency key.

No intent or confirm endpoint is exposed yet. There is deliberately no direct public create-reservation endpoint. The current reservations table supports test/imported demo occupancy only, with no HTTP writes. The intent schema, price snapshots and unique linkage will arrive together with tested confirmation transactions rather than unused columns now.

An intent prevents parameter changes and duplicate commits; it does not prove customer consent. Session identity is not authentication. The supplied third Builder report verifies runtime session availability in Preview, but marks action metadata as `untrusted_context_only`. The published read-only tool authenticates to this backend with a server-side API token. Trusted customer confirmation and authenticated session binding for future writes remain unresolved. Real commercial writes require a trusted authorization mechanism independent of the LLM.

## Boundaries and remaining work

The local development API has no authentication. The Akira deployment profile requires a server-side bearer token and registers only the search route. This slice has no rate limiting, quote engine, tax calculation, holiday calendar, write workflow or live provider integration. Before production usage add abuse controls, operational monitoring and backups. Akira serves the demo API through a dedicated HTTPS route. PostgreSQL runs on the same host through a Unix socket. Migrations use a separate identity from the API, whose database role has read-only access. Docker Compose is for local development. The repo tests a reference adapter with the HTTP API and real PostgreSQL. The production Builder tool and renderer are maintained in Agentplace and were verified separately in Preview and through the published agent.
