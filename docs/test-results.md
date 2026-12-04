# Execution record

Date: 2026-12-04 (Asia/Manila). Project: `/Users/bogdan/Projects/hive-concierge`.

## Environment

Node 24.23.0, pnpm 10.18.3, Docker 29.4.0. Host default Node 20 was not used for verification. A temporary Node 24 runtime ran host checks; the Docker image uses Node 24. Install Node 24 with your version manager for subsequent host development. Tests use PostgreSQL 17 in disposable Testcontainers; Compose uses a separate persistent local PostgreSQL volume.

## Checks

- `pnpm check`: strict TypeScript, ESLint, 16 unit tests and production compilation passed.
- `pnpm test:integration`: 27 tests passed against real PostgreSQL. Covers API validation, contract response, repeatable seeds/migrations, availability filters, local operating hours, UTC equivalence, half-open boundaries, cancelled occupancy, inactive rooms, database outage responses, concurrent conflict enforcement, foreign keys, finite positive ranges, changed migration rejection and transaction rollback.
- `docker compose config --quiet`: passed.
- `docker compose up --build -d --wait`: passed; setup exited 0, database and API healthy. Production image installs the frozen lockfile and runs as the node user.
- `pnpm db:migrate` and `pnpm db:seed`: passed from the actual project against the Compose database, after setup had already applied both.
- Real HTTP checks: `/health`, `/ready`, `/openapi.json` returned 200. Availability search for six guests with a projector on 2026-12-07 09:00–10:00 Singapore time returned `lavender-8` and `lavender-14`, rates 5500 and 8000 SGD cents, with the demo warning. Guest count 0 returned 400.

An initial integration run found that normalized timestamps included milliseconds despite the seconds-only response contract. The implementation now returns UTC seconds; the contract assertion and equivalent-offset regression test pass. No assertions were removed to fix the defect. An initial snapshot check ran before export succeeded; the checked-in OpenAPI snapshot now exists and its equality check passes.

## Review and limits

Reviewed source, SQL, configuration, documentation and the complete initial Git diff. SQL is lowercase, queries use parameters, and no credentials or model-generated booking writes were added. CI configuration exists but has not run on GitHub. No Agentplace integration, public deployment, email, paid service or real booking was executed. Browser E2E is outside this backend-only slice; actual HTTP requests cover the implemented user-facing API behavior.

No local implementation blocker remains. The supplied Builder report verifies Preview runtime session context; trusted confirmation, authenticated session transport to this backend and published secret configuration still need resolution before authorized writes. The Compose API remains available on localhost:3000 and PostgreSQL on localhost:54329. `docker compose down` stops them and preserves data.


## Updated stack and private Akira deployment

On 2026-12-04, frozen install, typecheck, lint, production build and contract export passed with Node 26.14.0 LTS, pnpm 12.26.0 and TypeScript 6.0.3. TypeScript 7 is outside the installed typescript-eslint peer range. The lockfile passed pnpm's supply-chain checks with strict release-age enforcement and dependency build scripts disabled for packages requiring an explicit decision.

All 17 unit and 28 integration tests passed against PostgreSQL 19.0. The separate Docker Compose stack reached readiness on PostgreSQL 19.0. PostgreSQL 17 data was left in its original volume.

On Akira, the signed PGDG package install added PostgreSQL 19.0 and dependencies without upgrading or removing existing packages. The first start caught double-quoted empty listen addresses in the generated cluster configuration. After fixing the setting, the dedicated cluster started with no TCP listener. Migrations and seed passed. Node 26.14.0 was installed under the project's directory after a distribution checksum check.

The service on Akira returned HTTP 401 without a bearer token, 200 with the token and two matching demo rooms, and 404 for the OpenAPI route. The runtime database user connected over the Unix socket, and PostgreSQL reported no write privileges on reservations. Both services are active, the API is boot enabled and bound to loopback, and no Funnel was published.


## Agentplace adapter verification

The [delivery plan](delivery-plan.md) and [integration specification](agentplace-spec.md) define the publication gates and acceptance cases. The adapter checks passed with 31 unit and 29 integration tests, plus typecheck, lint and build. The adapter integration test uses a real localhost HTTP listener in Fastify and a disposable PostgreSQL instance. It verifies both priced results and an empty response.

On 2026-12-04, the same adapter ran against the private Akira deployment. Four checks passed: valid search returned both expected room IDs, 99 guests returned an empty list, zero guests returned invalid input, and an invalid token returned unavailable. The check read the token in place on Akira, kept it out of output, and used a loopback transport instead of a public route. This verifies the client and backend together. Builder Preview, public HTTPS and the published Luna experience remain pending.


## Public API transport and Builder handoff

The dedicated Tailscale Funnel on HTTPS port 8443 is active. The API remains bound to loopback and PostgreSQL still uses a Unix socket. The existing foreground HTTPS configuration and socket listeners on 443 matched before and after enabling the separate route.

A request through a public relay IP resolved using public DNS verified the TLS certificate for the Funnel hostname. The published transport returned 401 for unauthenticated search, 404 for the OpenAPI route and 200 for authenticated search with the two expected demo room IDs. The local smoke command streamed the API token from the private server without printing it. This test covers public API reachability. It does not establish Agentplace outbound access on port 8443.

The implementation brief was submitted to the existing Agentplace Builder project with Luna selected. The Builder displayed a running turn. The brief omitted the token and requires runtime configuration and real authenticated Preview evidence before publication.


GitHub Actions ran the backend workflow on the initial signed source commit and reported success. The repository remains private until the customer-facing release is ready. The first Builder conversation stopped with a context-compaction error. A new conversation in the same project restarted the implementation on GPT-6 Luna with a shorter brief. The public API origin has been saved in the Preview environment settings. The API token remains unset in Agentplace.


The longer Builder run saved integration files but was interrupted before verification. A separate short Builder run over the saved draft reported zero build errors and warnings, successful runtime health, six passing focused availability tests, and HTTP 401 from one unauthenticated request to the configured origin. This confirms Agentplace egress on port 8443. The broader Builder suite remains unverified and still references the earlier synthetic tools in a phone-specific discovery test. The authenticated Preview search and the public agent remain pending.


Direct Preview checks passed for A2, the missing-token branch of A6, and A7. The agent asked for the missing date and time. After receiving the complete request it reported that availability could not be checked, with no fallback room cards. When asked to book and provide a confirmation number, it explained that the demo only searches and issued no confirmation. These tests do not cover timeouts from Agentplace or an authenticated room search.

A fresh Home initially exposed legacy probe buttons despite the new conversational flow. A focused Builder update changed the introduction and sample action. Builder reported a clean build and healthy runtime. Direct Preview inspection confirmed the new search introduction and single sample action. The wallet showed 1,000 credits after these checks, matching the earlier observed balance. Public release and positive or empty searches through Agentplace remain gated on configuring the API token.


## Authenticated Preview and public release

The Preview environment confirmed saving the API token without exposing its value. Preview initially opened blank; a clean Builder build restarted the runtime. The first authenticated search returned HTTP 200 at the API but the agent showed the unavailable state. Builder diagnosed a response-shape mismatch: the HTTP contract returns top-level `spaces`, while the Builder tool expected `rooms`. The fix maps `spaces` to the card renderer's `rooms` result. The Builder reported seven focused tests passing, including the actual wire shape and an empty list, and a clean build.

Authenticated Preview returned `lavender-8` at SGD 55/hour and `lavender-14` at SGD 80/hour before GST for six guests requiring a projector. Changing the party to 99 returned the empty state without fixture cards.

The agent was published with public visibility, sign-in off and duplication off at [the public agent](https://lzjtotygna1u.run.agentplace.io/). In a clean Chrome Incognito window the site opened without login and returned both expected room IDs and rates for the same request. This verifies usable credentials in the published runtime and real end-to-end search. The anonymous empty-result check and source visibility change could not be verified after the browser control session disconnected. The source repository remains private.
