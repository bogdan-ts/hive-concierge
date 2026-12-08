# Hive Concierge technical note

The [published Luna agent](https://lzjtotygna1u.run.agentplace.io/) was verified in fresh anonymous sessions. The [verification record](test-results.md) lists observed outcomes along with remaining checks.

## Customer experience

Finding a room takes more than reading a room list. A visitor needs to know whether the room fits their group, has the right equipment, and is available for the whole meeting. Hive Concierge takes those requirements in conversation, asks for missing details, and shows matching rooms. The demo uses The Hive Lavender as its business context. Room capacities and reference hourly rates draw on public material. The demo calendar and occupancy are synthetic. Cards distinguish these results from an actual booking or tax-inclusive quote.

## Architecture and reliability

Agentplace and Luna interpret the conversation and render the result. A server-side tool calls a single Fastify search endpoint using a bearer token. The tool validates the card fields before returning them to Luna. PostgreSQL supplies the room and time data and determines availability. The backend validates offset-bearing timestamps and checks business hours in Singapore time. It computes the pre-GST interval total from integer SGD cents, rounding half cents up. It represents occupancy as half-open intervals and excludes overlapping active reservations. A database constraint enforces that invariant even when independent attempts race. This release exposes only search, so visitors cannot create or modify reservations.

The backend runs on Akira, behind a dedicated public HTTPS route on port 8443. Authenticated searches share a 60-request process-level limit per minute. Fastify binds to loopback, PostgreSQL uses a Unix socket, and the API database role has read-only access to the tables it needs. Local development uses Docker Compose and disposable PostgreSQL integration tests. The test suite verifies request authentication, positive and empty searches, overlap behavior and database conflicts. The reference tool has also been exercised against the private deployment. These checks cover the backend and tool transport. In anonymous published use, the agent returned the two expected rooms and correct interval totals for 30, 90 and 120 minutes. A follow-up filter and a time change updated the cards, and the interval price remained visible on a narrow viewport. The empty state offered an adjustment in Preview and in a fresh anonymous published session. Missing-end-time handling varied across two anonymous trials, which illustrates where the conversation still depends on Luna.

## Platform observations and production changes

The first authenticated Preview request returned HTTP 200 but showed an unavailable state because the Builder adapter expected `rooms` where the API returned `spaces`. The fix explicitly maps the API response into the card contract, with regression tests for populated and empty lists.

The Builder probe reported that Luna could make a server-side REST call with a custom header and carry a selected room identifier into a subsequent turn. Action metadata was marked `untrusted_context_only`, and the model authored the next rendered properties. That makes the platform suitable for search and read-only room discussion. A commercial booking would need independent proof of customer authorization. The published search succeeded with the server-side credentials configured in Preview. The test establishes that the published tool could use the credentials for this deployment, without relying on an assumption about how future publishes inherit them.

For production, I would integrate the business's authorized inventory provider, make prices and tax rules authoritative, and add monitoring, abuse controls and recoverable backups. I would introduce short-lived reservation intents only with trusted confirmation. An intent would bind the room, time and price server-side; a database transaction would recheck availability and return the existing reservation on a retry. The same database exclusion invariant would prevent conflicting writes.
