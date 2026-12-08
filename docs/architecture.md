# Architecture and decisions

A modular monolith: The published Agentplace agent calls the Fastify REST API. Fastify validates with Zod, normalizes timestamps to UTC, and delegates availability queries to the availability module. The pg driver executes parameterized SQL against PostgreSQL. The availability module calculates each interval total from the hourly price in integer SGD cents, rounded half up. Fastify uses Pino for correlated request logs. Bodies and raw database errors are not logged. Pool connection and statement timeouts bound database failures. Shutdown closes the listener and pool.

## Storage

Locations have explicit IANA timezones and source metadata. Spaces contain capacity, amenity codes and integer hourly reference prices in SGD minor units. One rate per room and one opening window per weekday are enough for this slice; separate amenity and pricing-rule tables add no current behavior. Synthetic business hours are distinct from public business facts.

Reservations hold demo occupancy blocks with half-open `[start, end)` timestamptz ranges. `btree_gist` and a partial exclusion constraint prevent concurrent overlapping confirmed rows per space; cancellation releases occupancy. Adjacent reservations are valid. Availability uses the same range operator, never application-side conflict checks. Starts and ends must be finite with a positive duration at most eight hours. The migration runner serializes with a session advisory lock, applies each version transactionally and verifies checksums on repeat runs. Seeds are a single additive transaction and do not overwrite existing data.

## Demo reservations

The web form is a separate browser flow. Agentplace can prefill a room and interval through a link. A visitor reviews the backend price and confirms on the API origin. An expiring intent stores the room, interval, guest count, price and a hash of a random browser cookie. Review does not reserve inventory.

Confirmation takes the intent ID, checks the browser cookie and locks the intent row. It replays the existing reference on retry, rejects an expired intent, then rechecks price and availability before inserting the reservation and linking it atomically. The PostgreSQL exclusion constraint wins concurrent fights for the same room and overlapping time. An authorized provider and customer identity would still be required for a commercial reservation.

Agentplace also supports explicit booking commands in chat. Its server tool binds the selected room to the latest verified search in that session and checks the raw customer turn before calling the bearer-protected endpoint. The request key and session digest give stable replay identity. The shared confirmation transaction enforces the same availability and price checks as the browser flow.

## Boundaries and remaining work

The local development API has no authentication. The Akira deployment profile requires a server-side bearer token for search and can enable the separate browser form. The public service applies a 60-search fixed window per process after bearer verification. The demo uses pre-GST reference prices and synthetic business hours. A production deployment would need edge and per-caller limits, operational monitoring, backups, tax calculation, holiday-aware inventory and an authorized booking provider. See the [threat model](threat-model.md). Akira serves the demo API through a dedicated HTTPS route. PostgreSQL runs on the same host through a Unix socket. Migrations use a separate identity from the API, whose database role has read access and narrow insert and update privileges for demo booking. Docker Compose is for local development. The repo tests a reference adapter with the HTTP API and real PostgreSQL. The production Builder tool and renderer are maintained in Agentplace and were verified separately in Preview and through the published agent.
