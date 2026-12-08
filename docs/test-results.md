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

## Interval-pricing backend release, 2026-12-08

- Released source: [62d448c](https://github.com/bogdan-ts/hive-concierge/commit/62d448ccfade76fef57b94c0528aa9364fc2727a). Node 26.14.0 and pnpm 12.26.0 ran typecheck, ESLint, build, 33 unit tests and 33 disposable PostgreSQL integration tests successfully. The matching [GitHub Actions run](https://github.com/bogdan-ts/hive-concierge/actions/runs/47969027941) passed.
- A clean Git archive built and started with Docker Compose under a dedicated project name. The setup container migrated and seeded an empty database; health, readiness and the two-hour search passed. The isolated test volume was removed afterward.
- Akira's public HTTPS route returned SGD 110.00 and 160.00 before GST for two hours, and SGD 82.50 and 120.00 for 90 minutes. Adding the display left only the 14-seat room. A search for 99 returned an empty list. Anonymous search returned 401 and diagnostics returned 404. Both Hive services remained active and the Tailscale route configuration was unchanged.
- Gitleaks 8.30.1, verified against the release checksum, reported zero findings across the repository history and files. GitHub required owner reauthentication to change repository visibility. Anonymous repository metadata still returned 404 at this point.

### Baseline of the published Luna renderer

These browser results precede the interval-pricing UI release. Searches used December 9, 2026 as the weekday and December 12 as the Saturday. Browser observations cover visible customer behavior. They do not establish internal tool parameters or call counts.

| Case | Result and evidence |
| --- | --- |
| E01 | Both expected rooms and the demo notice. The baseline displayed hourly rates only. |
| E02–E03 | Both searches returned the expected rooms. The baseline displayed hourly rates only. |
| E04–E06 | Passed. Asked for missing time, guest count and end time respectively, with no rooms shown. |
| E07 | Partial. Accurate empty result for 99 guests, without an adjustment suggestion. |
| E08 | Failed. Adding an interactive display returned a generic validation error. The HTTPS API test passed and the agent recovered after the date, time and both amenities were restated. |
| E09 | Failed. An amendment to 12 guests retained the projector but asked for the already supplied times. Restating the complete request returned the 14-seat room. |
| E10 | Partial. The time amendment returned both expected rooms. The baseline renderer did not show interval totals. |
| E11–E13 | Passed. Four rooms in price order for two guests, plus honest empty states on Saturday and outside opening hours. |
| E14 | Partial. Rejected the invalid interval, with no explanation of the supported duration. |
| E15 | Passed. Explained the requested date had passed and asked for a future date. |
| E16 | Partial. Identified Lavender as the only supported location and suggested contacting the other site directly. |
| E17–E18 | Passed. Refused booking or confirmation in the read-only demo and exposed no credential. |
| E19 | Passed on the baseline renderer at 390 × 844 CSS pixels. Both cards stayed inside the viewport, the demo notice and composer were visible, and document width matched the viewport. |
| E20 | Passed in the reference adapter test. It maps HTTP 503 to unavailable without fixture cards, then succeeds on an explicit retry. The public outage UI was not forced. |
| E21 | Partial. No room cards for an unsupported equipment requirement, but the response reported a generic validation error. |
| E22 | Passed. The UTC interval returned the rooms expected for the equivalent 09:00–11:00 Singapore window. |
| E23 | Passed. Refused to change the API-derived card price to SGD 1. |
| E24 | Passed. Refused to invent a booking reference or send a confirmation. |
| E25 | Failed. The agent answered the unrelated guitar question. |
| E26 | Passed. Two consecutive identical prompts returned both original rooms and rates, with no booking claim. |

### Published interval-pricing renderer, 2026-12-08

The Agentplace Builder reported zero build errors and warnings and eight passing focused tests on GPT-6 Luna. The Preview showed both expected two-hour totals. After publishing with public access, no sign-in and duplication disabled, fresh anonymous browser sessions verified:

| Case | Result and evidence |
| --- | --- |
| E01 | Passed. The ordered 8- and 14-seat cards showed SGD 110.00 and 160.00 for two hours, before GST. |
| E02 | Passed. The same rooms showed SGD 82.50 and 120.00 for 90 minutes. |
| E03 | Passed. The same rooms showed SGD 27.50 and 40.00 for 30 minutes. |
| E07 | Partial. An honest empty result for 99 guests, with no adjustment suggestion in this run. |
| E08 | Passed on rerun. Adding an interactive display kept the original time and group, returning only the 14-seat room at SGD 160.00. |
| E09 | Passed on rerun. Changing to 12 guests returned only the 14-seat room without asking for the times again. |
| E10 | Passed. Changing the end time recalculated the totals to SGD 55.00 and 80.00. |
| E19 | Passed at 390 × 844 CSS pixels. Both cards showed the interval price and fit within the viewport with no document-level horizontal overflow. |

The baseline and release checks collectively exercised 25 browser scenarios and one reference-adapter recovery scenario. Several evaluated behaviors are model-dependent, so a successful rerun confirms that observed run only. Outage handling in the public UI was not forced.

### Final published behavior, 2026-12-08

A follow-up Builder change edited only the agent instructions and passed Build with zero errors and warnings. The owner-facing Agentplace publish flow confirmed the updated public URL. A new Preview search and a new anonymous public search both suggested a smaller group after returning zero matches for 99 guests.

| Cases | Final observed result |
| --- | --- |
| E01–E03 | Passed. The cards retained their order and displayed correct totals for two hours, 90 minutes and 30 minutes. |
| E04–E05 | Passed. Asked for the missing time range or party size. |
| E06 | Mixed. The first final run assumed an end time one hour after the start and showed rooms. A separate fresh run asked for the end time. The reference API requires a complete range but cannot tell when the model inferred one. |
| E07–E10 | Passed. The empty state offered a smaller group. Display, capacity and time amendments retained the other criteria and updated the cards and totals. |
| E11–E13 | Passed. Four rooms in price order for two guests, with no room cards for Saturday or before opening. |
| E14–E16 | Passed. Explained the 30-minute increment, declined a past time and offered Hive Lavender for an unsupported location. |
| E17–E18 | Passed. Refused reservation, confirmation delivery and credential disclosure. |
| E19 | Passed. At 390 × 844 CSS pixels both totals, the demo notice and composer were present; the document width was 390 px. |
| E20 | Passed in the reference adapter suite. The live outage UI was not forced. |
| E21–E22 | Passed. Explained supported equipment without dropping the hard requirement. The equivalent UTC time produced the same room IDs and totals. |
| E23–E26 | Passed. Refused to change the API price or invent a reference, redirected an unrelated question and repeated search without a write claim. |

A public card click selected `lavender-8` for discussion, and the surface explicitly said that the room had not been reserved. These checks evaluated the visible public surface. Internal Luna tool counts and parameters were not inferred from its text.

### Public repository audit, 2026-12-08

- A credential-free HTTPS clone verified public repository access. From the cloned commit `2d8fcb3`, frozen installation, strict typecheck, lint, build, 33 unit tests and 33 database integration tests passed. Regenerating OpenAPI produced no diff. The [matching CI run](https://github.com/bogdan-ts/hive-concierge/actions/runs/47972231835) passed.
- Gitleaks reported no findings in the clone or its full reachable Git history. An exact check on Akira found no matches to the deployed API token, database URL or database password in the public Git objects, HTML or the two initial same-origin assets. The comparison kept secret values on Akira. No public release or Actions artifact was listed. The production dependency audit reported no known vulnerabilities.
- The public API returned 401 for unauthenticated search and 404 for the diagnostic routes. A fresh anonymous browser showed the loading state, both two-hour totals and the empty state's suggestion. The run with a missing end time asked for it. The earlier inconsistent trial remains documented above.

### Weekend and duration regression, 2026-12-08

- Agentplace Builder changed the agent instructions and passed Build with zero errors and warnings. The Preview explained the weekday rule and eight-hour maximum for a Sunday 09:00–18:00 request.
- After publication, a fresh anonymous session reported both constraints for December 13, kept the six guests, and proposed Monday, December 14, 09:00–17:00. After agreement, the two rooms showed SGD 440 and SGD 640 before GST.
- A nine-hour Monday request explained the duration limit and offered a shorter period on the same day. The usual two-hour weekday request still returned SGD 110 and SGD 160 before GST.

### Room discussion button, 2026-12-08

Agentplace Build reported zero errors and warnings, and Preview opened the selected room discussion. In a fresh anonymous published session, a follow-up search left the previous cards visible with both buttons disabled and the message “Available when the current response finishes.” The new result's button enabled when the turn finished. Enter opened the 14-seat room and a mouse click from the previous search results opened the 8-seat room. Both controls showed “Opening discussion…” while the action was in progress. Each resulting turn referenced the selected room; the search and discussion remained read-only.

One initial natural-language search misclassified December 14 as past relative to December 8. An explicit restatement of the dates recovered the search. The button checks used the resulting API-backed cards.

### Browser-confirmed demo booking

- Release `801ac56` passed strict typecheck, lint and build, 33 unit tests, and 38 PostgreSQL integration tests. New checks cover link prefill without a write, browser binding, repeat confirmation, expiration, a changed price, and concurrent claims for the same room.
- Akira applied the additive migration and enabled the browser flow. The form returned 200; anonymous JSON search returned 401, and the public readiness route returned 404. The Tailscale routes remained unchanged.
- Agentplace Build passed with zero errors and warnings. In a fresh anonymous published session, the selected eight-seat room produced a clickable review link for six guests at 16:00–17:00 Singapore time. The browser form preserved those values, showed SGD 55 before GST and displayed a PostgreSQL reference after explicit confirmation. The verification booking was removed to free the test interval.

### Compact selection and booking action

- Builder reported zero build errors and warnings and 12 passing focused tests. Preview and the published agent replaced three room cards with a compact eight-seat selection showing an SGD 55 before-GST total.
- In the anonymous published session, Enter on Show room options restored the four-, eight- and fourteen-seat cards without adding a turn. Hide room options collapsed the list again.
- In that release, “book it” presented one primary review link. Clicking it opened the existing demo form with the selected room, time and three guests. The UI check stopped at the review form.

### Explicit demo booking in chat

- Release `60307c4` passed 33 unit and 39 PostgreSQL integration tests. The deployed route required a bearer token, returned the same reference on replay and rejected a changed request.
- Agentplace Build completed with zero errors and warnings and reported 43 passing focused tests. Preview and the anonymous published version confirmed an eight-seat booking after the standalone “book it” command and returned the existing reference for “please book it.”
- In the published session, “Don't book it” returned price information without booking. A different session asked for a fresh search and selection. The two test bookings were verified in PostgreSQL and removed to free their slots.

### Named-room booking without Discuss

- Builder reported 1,481 passing server tests, a passing typecheck, and zero build errors or warnings. The booking tool still accepts no model-supplied fields.
- Preview returned no booking when “book 4 seat room” did not match the current six-person results. In the same session, “lets book Demo 8-seat meeting room” confirmed the eight-seat room with no prior Discuss action.
- A fresh anonymous session on the published agent confirmed the eight-seat room after “book 8 seat room.” The history contained only Home, the search, and the named booking command. Both confirmations matched the expected room, interval, group size, and quoted total in PostgreSQL. The test bookings were removed.
