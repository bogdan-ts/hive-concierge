# Deployment on Akira

The service profile binds Fastify to `127.0.0.1:3100` and exposes `POST /v1/availability/search` and the optional demo booking profile. The profile includes the browser flow and bearer-protected `POST /v1/demo/book`. systemd starts Node as a dedicated dynamic user with a read-only filesystem view, private temporary storage, no access to user home directories, and memory, CPU and task limits. The service uses a project-owned Node 26 LTS runtime under `/opt/hive-concierge/node`. The proposed loopback port and Funnel port 8443 were free when checked on 2026-12-04.

## Prepare and verify the private service

1. Use PostgreSQL 19 from the signed PostgreSQL Apt Repository for Ubuntu and create a dedicated `19/hive` cluster and demo database on Akira. Verify the package transaction changes only the planned additions before installing. Keep the service tied to this specific cluster. Set `listen_addresses = ''` and use the Unix socket at `/var/run/postgresql`. Confirm PostgreSQL has no TCP listener before starting the API. Use SCRAM authentication for the app database role through the socket. Keep administrative peer authentication for the PostgreSQL OS account. On a fresh package install, configure the cluster before starting it.
2. Apply the migrations and demo seed as the database owner. Use a separate runtime role with only `connect` on the demo database, `usage` on its application schema, and `select` on `locations`, `spaces`, `business_hours` and `reservations`. To enable demo bookings, also grant select and insert on `demo_booking_intents`, update on its `reservation_id` column, and insert on the reservation columns `space_id`, `starts_at` and `ends_at`. Grant insert on `chat_request_id` after migration 003 for the agent endpoint. Set `ENABLE_DEMO_BOOKING=true` in the root-only service environment after applying the migration and grants. Refuse other local runtime-role connections through the database authentication configuration. Keep the existing OpenClaw configuration separate. If using Supabase instead, use a verified TLS connection, a direct or session-pooler connection for migrations, and disable Data API for the project.
3. Place the verified Node 26 LTS distribution, compiled files and production dependencies under root-owned `/opt/hive-concierge`. Install the bundled systemd unit. Store `DATABASE_URL` for the runtime role (with `host=%2Fvar%2Frun%2Fpostgresql` in the local DSN query string) and `AGENTPLACE_API_TOKEN` in root-readable `/etc/hive-concierge.env`. Generate the API token with `openssl rand -hex 32`. Put it in the Agentplace server-side environment before configuring the tool. Keep both secrets out of Git, commands saved in shell history, model inputs, and logs.
4. Verify the systemd unit, start it and check the local listener. A JSON search without a valid bearer token must return 401. A valid authenticated search must return 200. The local diagnostic routes should return 404 in this profile.

## Publish and validate

Use only a dedicated Funnel mapping from HTTPS port 8443 to `http://127.0.0.1:3100`. Keep the existing 443 service separate. First confirm that the tailnet already permits Funnel for this device or approve a policy scoped to Akira. Review the pending policy changes if Tailscale asks to enable the feature. Funnel publishes a public HTTPS address that includes the machine's tailnet hostname, with a nonstandard port. Verify that Agentplace can reach it from Preview and from a published session. Verify an external request without the token receives 401.

Rollback by removing only the port 8443 Funnel mapping and stopping the Hive Concierge unit. Check that the existing OpenClaw route is healthy before and after activation. The database remains available independently of the service. Do not reset the shared Tailscale configuration as part of rollback.

The public route and Agentplace publication are separate steps. Keep the database accessible through its Unix socket only.


## Active private deployment

On 2026-12-04, Hive Concierge started as `hive-concierge.service` under `/opt/hive-concierge`, using project-local Node 26.14.0 and PostgreSQL 19.0 in `postgresql@19-hive.service`. The Hive demo database uses UTF-8. The PostgreSQL Apt source is scoped by package pins. The database and API services started without changing the system Node executable.

The root-only environment file lives at `/etc/hive-concierge.env`. To verify connectivity, check both systemd units and the listeners: Fastify should listen on `127.0.0.1:3100`, and PostgreSQL should have no TCP listener on 5432. Stop the API with `systemctl stop hive-concierge.service`. The demo cluster and data can remain in place for the next start. A dedicated persistent Funnel on HTTPS port 8443 now proxies only to the loopback Fastify listener. The existing foreground HTTPS handler on 443 was verified unchanged. The existing service needs no network or database changes for Preview.
