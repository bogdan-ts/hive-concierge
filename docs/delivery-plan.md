# Hive Concierge delivery plan

Date: 2026-12-04. The Agentplace take-home submission is complete when an anonymous reviewer can use the public Luna agent to search for meeting rooms through our API and can inspect the code and technical note.

## Execution order

| Step | Deliverable | Acceptance gate | Status |
| --- | --- | --- | --- |
| 1 | Freeze the read-only demo and define the customer behavior. | Scope, API mapping, failure behavior, test cases and proof requirements are written in the integration spec. | Complete |
| 2 | Prepare the tool and verify the existing backend. | Tool handles success, empty, invalid input and upstream failure. Existing backend checks pass. A tool-to-API test covers authenticated search against real PostgreSQL. | Complete |
| 3 | Enable and verify the dedicated HTTPS route. | From outside the tailnet, HTTPS works, an unauthenticated search gets 401, and an authenticated search returns demo data. The existing 443 listener and the PostgreSQL socket stay separate. | Complete |
| 4 | Wire the existing Agentplace Builder project in Preview. | The custom tool reads its token from a server secret, the live backend replaces fixture cards, and the Preview cases in the spec pass. | Complete. Authenticated Preview returned both expected rooms and an empty result for 99 guests. |
| 5 | Publish using Luna and test as a new visitor. | The owner authorizes publishing. From a fresh anonymous session a reviewer can complete the positive and zero-match journeys. Verify the configured Luna model and document any usage evidence that remains unavailable. | Published. Anonymous searches, interval pricing, amendments and empty results passed. The execution record includes the mobile check and model limitations. |
| 6 | Prepare the submission. | Reviewer can access the agent and code links. Technical note distinguishes verified behavior, platform limits and production changes. Draft the email for the owner to review. | The public agent and an unauthenticated GitHub clone were verified. The technical note and email draft are ready for the owner. |

Advance in order where a step depends on another. Prepare Builder input, evaluation cases and the technical note while waiting for the ingress gate. Record command and live results separately. Treat a blocked step as pending and cite the specific dependency.

## Decisions

- The MVP is room discovery and demo availability with reference hourly rates and deterministic interval totals before GST. Binding quotes and reservations remain follow-up scope.
- Keep Fastify and PostgreSQL on Akira. The API is bound to loopback and the database uses a Unix socket. A dedicated HTTPS mapping will expose the bearer-protected search only.
- The earlier Builder report confirmed fixed header-bearing REST requests in Preview. The published search verified that this deployment could access its server credential and reach Akira.
- Distribution uses the free Luna model and existing server. Send the application email only if the owner separately instructs us to send it.

See [integration specification](agentplace-spec.md), [Akira deployment](deploy-akira.md) and [execution record](test-results.md).
