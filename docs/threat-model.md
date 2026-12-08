# Threat model

The public visitor and Luna can supply search criteria. The Agentplace server owns the API credential. The HTTPS ingress ends at a loopback-bound Fastify instance on Akira. The database is reachable through a Unix socket by a restricted runtime role. The demo supports browser and chat reservations without customer accounts or payments.

| Threat | Implemented control | Residual risk |
| --- | --- | --- |
| Prompt injection or forged card action | The booking tool verifies the server-received customer command and the current session selection before it may write. The tool uses a fixed path and allowlisted output fields. The API validates parameters and determines the results and price. | Luna can still misinterpret a request or describe a result incorrectly. |
| Token disclosure or forwarding | Server secret, HTTPS, fixed origin and path, redirect rejection, constant-time token comparison and log redaction. | A stolen bearer token can search until rotated. Rotation requires coordination with Agentplace. |
| Input abuse or SQL injection | Strict payload validation, a body limit, bounded search horizon and response size, parameterized SQL, and database timeouts. | Public ingress can still receive unauthenticated traffic and consume network resources. |
| Excess tool usage | The single API process admits up to 60 authenticated searches per 60-second fixed window before body parsing or database access. Invalid bearer requests consume none of that budget. 429 carries `Retry-After`. | Visitors share the Agentplace credential and therefore a quota. A process restart resets the window. Multiple replicas would need shared or edge enforcement. |
| Exposure of Akira or other services | Dedicated HTTPS port, loopback listener, sandboxed service, socket-only database and tightly scoped database permissions. Diagnostic routes are local-mode only. | The tunnel and API share a host with other workloads. Review resource use and keep the ingress scoped. |
| Personal data or sensitive logs | The workflow requests only time, room criteria and group size. The API does not log bodies, secrets or session IDs. | Visitors can still type personal information into Agentplace. The production rollout would need retention and deletion rules. |

Before production, add edge and per-caller quotas, monitoring and secret rotation, separate tenant authorization, and test recovery from backups. A write workflow would also require trusted confirmation, transaction-level idempotency and a backend-authoritative booking provider.


## Demo booking extension

Both booking flows write only to synthetic inventory. Agentplace supplies a prefill link and receives no browser session credential or confirmation capability. Review creates a 15-minute intent with a hashed cookie binding. A different browser cannot confirm the intent. The origin uses a same-site cookie, a hidden intent ID, and a server-authoritative room, interval and price. The process caps form traffic separately from search. Duplicate confirmations reuse the linked reservation; PostgreSQL arbitrates conflicting writes. Anonymous visitors share the synthetic inventory, so they can occupy demo intervals. Commercial use needs customer authentication, tenant quotas, audit and data-retention controls.

The chat booking tool accepts no model arguments. It uses a bounded session cache, validates the selected room against the latest verified result, and derives a session key on the Agentplace server. The API protects this route with a bearer token and binds replays to that session and search. A process replacement can discard the selection cache and require the visitor to search again.
