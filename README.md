# Hive Concierge

Hive Concierge is an unofficial The Hive Lavender demo built with Agentplace and Luna. You can search synthetic meeting-room availability, compare interval prices and book a demo slot in chat or in a browser form.

## Try the demo

1. Open the [published Hive Concierge agent](https://lzjtotygna1u.run.agentplace.io/).
2. Ask: “Find a room for six with a projector at Hive Lavender next weekday from 9 to 11 am Singapore time.” If it asks for a date, provide a future weekday.
3. Compare the prices and send **book 8 seat room** if that room appears. The response shows a demo booking reference. To try amending criteria first, ask for an interactive display.

The [deployed availability API](https://vmi3257013.taila9f1a0.ts.net:8443/v1/availability/search) accepts authenticated POST requests from the Agentplace server. Run the API locally to try it directly without a token.

```mermaid
flowchart LR
  Visitor --> Agentplace["Agentplace UI and Luna"]
  Agentplace --> Tool["Server-side search and booking tools"]
  Tool -->|"HTTPS + bearer"| API["Fastify: price, availability and confirmation"]
  API -->|"SQL via Unix socket"| DB["PostgreSQL: inventory and occupancy"]
```

## Demo booking

After an availability search, say **book 8 seat room** if that room appears in the results. You can also select a room and say **book it**. The agent returns a reference after the demo booking succeeds. You can also use the selected room's **Review demo booking** button or [open the booking form](https://vmi3257013.taila9f1a0.ts.net:8443/demo/book). Local Compose serves the same form at `http://localhost:3000/demo/book`. Choose a room, Singapore time and group size. Review the price and select **Confirm demo booking** to receive a reference. The demo uses shared synthetic inventory and does not contact The Hive, collect customer details, take payments or send messages.

The browser flow serves HTML. `GET /demo/book` can prefill `spaceId`, `startsAt`, `endsAt` and `guestCount`. `POST /demo/review` validates the form, calculates the price and creates a 15-minute intent bound to a same-site browser cookie. `POST /demo/confirm` takes only the intent ID. Confirmation rechecks inventory and price; it replays the same reference on a retry and returns a conflict if availability or price has changed.

## Requirements

Node 26 LTS, pnpm 12.26.0 and Docker with Compose. `.nvmrc` and `engines` select Node 26. Dependencies are exact versions in `package.json` with a committed lockfile. PostgreSQL 19 is used consistently in Compose and Testcontainers.

## Quick start: full stack

```sh
docker compose up --build -d --wait
curl http://localhost:3000/health
curl http://localhost:3000/ready
```

The setup service applies migrations and additive demo seeds before the API starts. Ports bind to localhost. The database password is a local fixture, never a production credential. PostgreSQL 19 starts with a new named volume. The prior PostgreSQL 17 volume remains available for an explicit export/import if you have data to keep. Stop with `docker compose down`; data remains in the named volume. Do not use `down -v` unless you intend to delete local demo data.

## Local development

```sh
nvm install
nvm use
npm install -g pnpm@12.26.0
pnpm install --frozen-lockfile
docker compose up db -d --wait
cp .env.example .env
set -a
. ./.env
set +a
pnpm db:migrate
pnpm db:seed
pnpm dev
```

Environment variables must be exported; the application does not implicitly load `.env`. `DATABASE_URL` is required; `HOST` defaults to `127.0.0.1`, `PORT` to 3000, `LOG_LEVEL` to info. Compose explicitly binds the container process to `0.0.0.0`.

## Search

This example picks the next weekday in Singapore and searches 09:00–11:00 local time. Run it after starting the local API.

```sh
node --input-type=module <<'JS'
const offset = 8 * 60 * 60 * 1000;
const date = new Date(Date.now() + offset);
do {
  date.setUTCDate(date.getUTCDate() + 1);
} while ([0, 6].includes(date.getUTCDay()));
const day = date.toISOString().slice(0, 10);
const response = await fetch("http://localhost:3000/v1/availability/search", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    locationId: "hive-lavender",
    startsAt: day + "T09:00:00+08:00",
    endsAt: day + "T11:00:00+08:00",
    guestCount: 6,
    amenities: ["projector"],
  }),
});
console.log(await response.text());
if (!response.ok) process.exitCode = 1;
JS
```

Expect the 8- and 14-seat rooms, with 2-hour totals of SGD 110 and SGD 160 before GST. The API returns hourly and interval amounts as integer SGD cents. It prorates by 30-minute slots and rounds half cents up.

`POST /v1/availability/search` requires locationId, startsAt, endsAt and guestCount. Amenities are optional. Unknown fields, offsetless timestamps and invalid calendar dates are rejected. Starts must align to 30-minute UTC boundaries, duration must be 30 minutes to 8 hours in 30-minute increments, start must be future and end within 90 days. A whole interval must fit synthetic weekday hours, 09:00–18:00 Asia/Singapore. Holidays are not modelled. Unknown locations and unavailable criteria return 200 with an empty list. Results are capped at 50. The deployed API allows 60 authenticated searches per process in a 60-second window, returning 429 with `Retry-After` on exhaustion.

GET `/health` is process liveness. GET `/ready` checks the required migration and whether the API database role can run the availability query. It returns 503 if either check fails. GET `/openapi.json` serves the OpenAPI 3.1 contract generated from the same Zod schemas as validation. The static snapshot is in `docs/openapi.json`; refresh it with `pnpm contracts:export` after contract changes. Semantic time rules are described in the contract because JSON Schema cannot express them all.

## Verification

```sh
pnpm check
pnpm test:integration
```

`check` runs strict typechecking, ESLint, unit tests and the production build. Integration tests start a disposable PostgreSQL container and test real SQL, API behavior and concurrent conflicts. A working Docker daemon is required; tests fail rather than silently skip when it is unavailable. Never point tests at a non-disposable developer database.

See [architecture](docs/architecture.md), [data sources](docs/data-sources.md), [discovery](docs/discovery.md) and [actual test results](docs/test-results.md). GitHub Actions runs the backend and reference adapter checks.

## Akira deployment

See [the Akira deployment profile](docs/deploy-akira.md) for a loopback-only service with bearer-protected search behind a dedicated HTTPS route. Local development uses the default `API_MODE=local`.

## Agentplace integration

Use the [delivery plan](docs/delivery-plan.md), [integration specification and acceptance cases](docs/agentplace-spec.md), and [Builder handoff](agent/builder-brief.md) to reproduce the Agentplace setup. The [public Luna agent](https://lzjtotygna1u.run.agentplace.io/) uses the API deployed on Akira. CI covers the standalone reference adapter in this repository. The published Builder tool and card renderer are maintained separately in Agentplace and were verified in Preview and in an anonymous published session. See the [technical note](docs/technical-note.md), [evaluation cases](tests/evaluations/README.md), and [threat model](docs/threat-model.md).
