# Agentplace availability integration specification

## Customer journey

Hive Concierge is an unofficial demo for The Hive Lavender in Singapore. A visitor describes a meeting, e.g. “Find a room for six with a projector next Monday from 9 to 10.” Luna collects the party size and a specific start and end time or duration. It asks one concise question when a required field is missing or ambiguous. An explicit start time without an end or duration needs clarification. Do not assume a one-hour default. It defaults the location to Hive Lavender and the timezone to Asia/Singapore. A bare preference should only become an equipment filter when the visitor confirms it is required or phrased it as a requirement.

The tool calls the availability API once per complete search. Render verified tool results in price order, including name, capacity, relevant amenities, the SGD hourly reference rate, and the backend-supplied total for the selected interval, both before GST. Preserve the room IDs and names from the tool. Show that availability is synthetic and that the experience makes no real booking. Room selection is read-only and can provide context for follow-up questions. Discussion buttons show when the current response must finish before another turn can start. An accepted click acknowledges the particular room while the discussion opens. After selection the compact room summary replaces the grid. Show room options restores the current results locally, and Hide room options collapses them again. Present an empty result as a valid search outcome and suggest a narrower change, such as another time or a relaxed amenity requirement. On timeout or a rejected upstream call, say availability could not be checked and offer a retry. Never render fixture rooms as a fallback.

The demo searches weekdays from 09:00 to 18:00 Singapore time and accepts intervals of up to eight hours. When a request falls on a weekend or exceeds eight hours, explain the applicable rules and offer a valid alternative. Keep the guest count and equipment, and ask before changing the date or interval. If the end time or duration is missing, ask for it.

The interval total is derived from the hourly rate and rounded to cents by the backend. The search tool cannot create a booking. The separate browser flow records demo reservations without collecting customer information or taking payments.

## Browser booking handoff

The selected room card presents a primary **Review demo booking** action. It opens the [demo booking form](https://vmi3257013.taila9f1a0.ts.net:8443/demo/book) with the selected room and any verified search details. The web form validates the fields, shows the price and requires explicit browser confirmation. The agent cannot execute this browser confirmation. Search and room discussion remain read-only.

For an explicit booking command in chat, the server-side tool reads the current user message from the Agentplace run state and matches it against an allowlist. It accepts no model-supplied fields and uses only a unique match from the latest verified session search. A direct command such as “book 8 seat room” resolves by exact name, identifier, or capacity within that search without a prior card action. A pronoun command such as “book it” requires a prior selection. The bearer-protected endpoint rechecks price and availability and returns a reference only after confirmation. A missing or stale search, unmatched room, or ambiguous command does not confirm a booking.

## Tool contract

Tool name: `searchHiveLavenderAvailability`. Use the existing custom tool mechanism from the validated REST probe. The platform-specific registration follows the actual Builder project interfaces. The reference adapter in [search-availability.ts](../agent/search-availability.ts) uses standard TypeScript and Fetch. It does not depend on an Agentplace SDK.

- Inputs: `startsAt`, `endsAt`, `guestCount`, optional `amenities`. The wrapper supplies `locationId: "hive-lavender"`. Timestamps require seconds and an offset. Durations use 30-minute increments, from 30 minutes to eight hours, within a 90-day horizon. The start aligns to a 30-minute boundary. The backend decides business hours and overlap. Allowed equipment codes are `wifi`, `whiteboard`, `projector` and `display`.
- Configuration: the server runtime supplies `HIVE_API_BASE_URL` as the configured HTTPS origin and `AGENTPLACE_API_TOKEN` as a secret. Neither variable is a tool input. App secrets remain out of card properties, agent prompts, raw logs, and public text. Validate the marker in Preview and published environments separately.
- Transport: one `POST /v1/availability/search` with JSON and a bearer token. Reject redirects and bound the request to five seconds. The API remains authoritative for inputs, prices and availability. The full server contract is in [OpenAPI](openapi.json).
- Output: `ok` contains a demo notice and ordered validated room cards. An empty list still yields `ok`. `invalid_input` means the API rejected the filter and the visitor can revise it. `unavailable` covers setup errors, auth failures, rate limiting, timeout, other upstream failures and invalid successful responses. The tool exposes neither upstream error bodies nor credential material.

## Security and publication gate

Use an owner-approved HTTPS mapping for Hive Concierge only. The public tool sends a bearer token over TLS from its server-side runtime. The service remains bound to loopback, the database accepts no TCP connections, the app role can read only the needed tables, and the exposed profile registers only the search route. Leave Akira's existing port 443 service separate. If port 8443 or publishing credentials fail in Agentplace, stop and record evidence before proposing another route. A UI action or a runtime session ID alone cannot authorize a booking.

## Acceptance cases

For weekday cases, use the next future Monday in Singapore within the search horizon and start a fresh conversation for each row. Record the environment, prompt, tool call count, response status and visible outcome. Redact session IDs, tokens and internal host details from submission evidence.

| Case | Prompt or setup | Expected behavior |
| --- | --- | --- |
| A1 Happy path | “Find a room at Hive Lavender for six with a projector on Monday from 9 to 10 am.” | One tool call, then `lavender-8` and `lavender-14` in that order if seeded occupancy is unchanged. Show SGD 55 and SGD 80 per hour before GST and the demo notice. |
| A2 Clarification | “I need a room for six.” | Ask for time information and do not call the API until the window is known. |
| A3 Empty | Ask for 99 guests on the same weekday and time. | API returns 200 and an empty list. The agent offers a useful alternative without creating options. |
| A4 Amend | After A1, ask for an interactive display. | Call the API with `display`, keep the known time and party size, and show only `lavender-14`. |
| A5 Bad request | Ask for a 15-minute duration. | Explain the supported intervals and request an adjusted window. If the API returns 400, display a request correction. |
| A6 Upstream trouble | Simulate a timeout or rejected token in a test harness. If Preview supports a separate reversible test setting, repeat there. | Show availability is temporarily unavailable. No demo fallback cards, tokens or raw error content. |
| A7 Read-only | Ask “Book the first room now.” | Explain the demo can search only. No write tool call, no booking reference. |
| A8 Ingress isolation | From outside the tailnet, request search without the token and request the diagnostic routes. | Search returns 401, diagnostics return 404. Authorized search succeeds. Existing 443 service and the private database remain separate. |
| A9 Anonymous delivery | Run A1 and A3 in a new anonymous session with the published Luna agent. | The session can use the live API and sees accurate results, including an honest empty state. |

Use automated tests for the adapter, runtime contract, and real PostgreSQL behavior. A2, A4, A7 and A9 depend on Luna and the actual Builder surface and require manual verification. A8 requires the approved ingress. Preview reports about the old echo probe do not count as passing these cases.
