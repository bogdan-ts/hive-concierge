import { searchHiveLavenderAvailability } from "../../agent/search-availability.js";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from "@testcontainers/postgresql";
import type { Pool } from "pg";
import { createPool } from "../../src/infrastructure/database/pool.js";
import { migrate, seed } from "../../src/infrastructure/database/migrate.js";
import { buildApp } from "../../src/app.js";
import { searchResponseSchema } from "../../src/contracts.js";
let container: StartedPostgreSqlContainer;
let pool: Pool;
let app: ReturnType<typeof buildApp>;
const body = {
  locationId: "hive-lavender",
  startsAt: "2026-12-07T09:00:00+08:00",
  endsAt: "2026-12-07T10:00:00+08:00",
  guestCount: 6,
  amenities: ["projector"],
};
const search = (patch: Record<string, unknown> = {}) =>
  app.inject({
    method: "POST",
    url: "/v1/availability/search",
    payload: { ...body, ...patch },
  });
const reserve = (
  start = body.startsAt,
  end = body.endsAt,
  status = "confirmed",
  space = "lavender-8",
) =>
  pool.query(
    "insert into reservations (space_id, starts_at, ends_at, status) values ($1, $2, $3, $4)",
    [space, start, end, status],
  );
beforeAll(async () => {
  container = await new PostgreSqlContainer(
    process.env.TEST_POSTGRES_IMAGE ?? "postgres:19.0-bookworm",
  ).start();
  pool = createPool(container.getConnectionUri());
  await migrate(pool);
  await migrate(pool);
  await seed(pool);
  await seed(pool);
  app = buildApp(pool, { now: () => Date.parse("2026-12-04T00:00:00Z") });
});
afterAll(async () => {
  if (app) await app.close();
  if (pool) await pool.end();
  if (container) await container.stop();
});
beforeEach(async () => {
  await pool.query("delete from demo_booking_intents");
  await pool.query("delete from reservations");
});
describe("PostgreSQL-backed HTTP API", () => {
  it("reports health and schema readiness", async () => {
    expect((await app.inject("/health")).json()).toEqual({ status: "ok" });
    expect((await app.inject("/ready")).statusCode).toBe(200);
  });
  it("is not ready when the migration exists but a search table is missing", async () => {
    await pool.query("alter table spaces rename to spaces_unavailable");
    try {
      expect((await app.inject("/health")).statusCode).toBe(200);
      const ready = await app.inject("/ready");
      expect(ready.statusCode).toBe(503);
      expect(ready.json()).toEqual({ status: "not_ready" });
    } finally {
      await pool.query("alter table spaces_unavailable rename to spaces");
    }
    expect((await app.inject("/ready")).statusCode).toBe(200);
  });
  it("applies migrations and seeds idempotently", async () => {
    expect(
      (await pool.query("select count(*)::int as count from spaces")).rows[0]
        .count,
    ).toBe(4);
    expect(
      (await pool.query("select count(*)::int as count from schema_migrations"))
        .rows[0].count,
    ).toBe(3);
  });
  it("returns ordered capacity and amenity matches satisfying the response contract", async () => {
    const response = await search();
    expect(response.statusCode).toBe(200);
    const data = searchResponseSchema.parse(response.json());
    expect(data.spaces.map((s) => s.id)).toEqual(["lavender-8", "lavender-14"]);
    expect(data.spaces[0]?.hourlyRateMinor).toBe(5500);
    expect(data.demo).toBe(true);
  });
  it("prorates a 90-minute interval and rounds a half cent up", async () => {
    await pool.query(
      "update spaces set hourly_rate_minor = 5501 where id = 'lavender-8'",
    );
    try {
      const response = await search({ endsAt: "2026-12-07T10:30:00+08:00" });
      const data = searchResponseSchema.parse(response.json());
      expect(
        data.spaces.map(({ totalAmountMinor }) => totalAmountMinor),
      ).toEqual([8252, 12000]);
    } finally {
      await pool.query(
        "update spaces set hourly_rate_minor = 5500 where id = 'lavender-8'",
      );
    }
  });
  it("filters individual amenities", async () =>
    expect(
      (await search({ amenities: ["display"] }))
        .json()
        .spaces.map((s: { id: string }) => s.id),
    ).toEqual(["lavender-14"]));
  it.each([
    { locationId: "missing" },
    { guestCount: 99 },
    {
      startsAt: "2026-12-05T09:00:00+08:00",
      endsAt: "2026-12-05T10:00:00+08:00",
    },
    {
      startsAt: "2026-12-07T08:30:00+08:00",
      endsAt: "2026-12-07T09:30:00+08:00",
    },
    {
      startsAt: "2026-12-07T17:30:00+08:00",
      endsAt: "2026-12-07T18:30:00+08:00",
    },
    {
      startsAt: "2026-12-07T23:30:00+08:00",
      endsAt: "2026-12-08T00:30:00+08:00",
    },
  ])("returns an empty result for %j", async (patch) => {
    const response = await search(patch);
    expect(response.statusCode).toBe(200);
    expect(response.json().spaces).toEqual([]);
  });
  it.each(["Z", "+16:00"])(
    "returns the same search results for equivalent instants expressed as %s",
    async (offset) => {
      const hour = offset === "Z" ? 1 : 17;
      const timestamp = (h: number) =>
        `2026-12-07T${String(h).padStart(2, "0")}:00:00${offset}`;
      const response = await search({
        startsAt: timestamp(hour),
        endsAt: timestamp(hour + 1),
      });
      const singapore = await search();
      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual(singapore.json());
    },
  );
  it("includes a booking ending at closing time", async () =>
    expect(
      (
        await search({
          startsAt: "2026-12-07T17:00:00+08:00",
          endsAt: "2026-12-07T18:00:00+08:00",
        })
      ).json().spaces,
    ).toHaveLength(2));
  it("excludes overlapping confirmed reservations", async () => {
    await reserve();
    expect(
      (await search()).json().spaces.map((s: { id: string }) => s.id),
    ).toEqual(["lavender-14"]);
  });
  it("allows both adjacent boundaries and ignores cancelled reservations", async () => {
    await reserve("2026-12-07T08:00:00+08:00", body.startsAt);
    await reserve(body.endsAt, "2026-12-07T11:00:00+08:00");
    await reserve(body.startsAt, body.endsAt, "cancelled");
    expect((await search()).json().spaces).toHaveLength(2);
  });
  it("ignores inactive spaces", async () => {
    await pool.query(
      "update spaces set active = false where id = 'lavender-8'",
    );
    try {
      expect((await search()).json().spaces).toHaveLength(1);
    } finally {
      await pool.query(
        "update spaces set active = true where id = 'lavender-8'",
      );
    }
  });
  it.each([
    { guestCount: "6" },
    { startsAt: "2026-12-03T01:00:00Z" },
    { endsAt: "2027-03-05T10:00:00+08:00" },
    { extra: true },
  ])("rejects invalid HTTP requests %j", async (patch) => {
    const response = await search(patch);
    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe("VALIDATION_ERROR");
  });
  it("handles malformed JSON and unknown routes consistently", async () => {
    const bad = await app.inject({
      method: "POST",
      url: "/v1/availability/search",
      headers: { "content-type": "application/json" },
      payload: "{",
    });
    expect(bad.statusCode).toBe(400);
    expect(bad.json().error.requestId).toBeTruthy();
    expect((await app.inject("/missing")).json().error.code).toBe("NOT_FOUND");
  });
  it("serves an OpenAPI document", async () =>
    expect((await app.inject("/openapi.json")).json().openapi).toBe("3.1.0"));
  it("remains live but becomes unready with a disconnected database", async () => {
    const downPool = createPool(container.getConnectionUri());
    await downPool.end();
    const down = buildApp(downPool);
    try {
      expect((await down.inject("/health")).statusCode).toBe(200);
      expect((await down.inject("/ready")).statusCode).toBe(503);
      const failed = await down.inject({
        method: "POST",
        url: "/v1/availability/search",
        payload: {
          ...body,
          startsAt: new Date(Date.now() + 86400000)
            .toISOString()
            .replace(/T.*/, "T01:00:00Z"),
          endsAt: new Date(Date.now() + 86400000)
            .toISOString()
            .replace(/T.*/, "T02:00:00Z"),
        },
      });
      expect(failed.statusCode).toBe(503);
      expect(failed.json().error.message).toBe(
        "Service temporarily unavailable",
      );
    } finally {
      await down.close();
    }
  });
});
describe("Database invariants", () => {
  it("rejects concurrent overlapping bookings with SQLSTATE 23P01", async () => {
    const results = await Promise.allSettled([reserve(), reserve()]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const rejected = results.find((r) => r.status === "rejected");
    expect(
      rejected?.status === "rejected" &&
        (rejected.reason as { code: string }).code,
    ).toBe("23P01");
  });
  it("allows the same interval in different rooms", async () => {
    await reserve();
    await reserve(body.startsAt, body.endsAt, "confirmed", "lavender-14");
  });
  it("enforces nonempty positive finite intervals and foreign keys", async () => {
    await expect(reserve(body.startsAt, body.startsAt)).rejects.toMatchObject({
      code: "23514",
    });
    await expect(reserve(body.endsAt, body.startsAt)).rejects.toBeDefined();
    await expect(reserve("-infinity", body.endsAt)).rejects.toMatchObject({
      code: "23514",
    });
    await expect(
      reserve(body.startsAt, body.endsAt, "confirmed", "unknown"),
    ).rejects.toMatchObject({ code: "23503" });
  });
});

describe("Migration safety", () => {
  it("rejects changed applied migrations", async () => {
    const directory = await mkdtemp(join(tmpdir(), "hive-migrations-"));
    try {
      await writeFile(join(directory, "001_initial.sql"), "select 1;");
      await expect(
        migrate(pool, pathToFileURL(directory + "/")),
      ).rejects.toThrow("Migration checksum mismatch");
    } finally {
      await rm(directory, { recursive: true });
    }
  });
  it("rolls back failed migrations and releases the migration lock", async () => {
    const directory = await mkdtemp(join(tmpdir(), "hive-migrations-"));
    try {
      await writeFile(
        join(directory, "999_failure.sql"),
        "create table migration_probe (id integer); select * from nonexistent_table;",
      );
      await expect(
        migrate(pool, pathToFileURL(directory + "/")),
      ).rejects.toBeDefined();
      expect(
        (await pool.query("select to_regclass('migration_probe') as relation"))
          .rows[0].relation,
      ).toBeNull();
      expect(
        (
          await pool.query(
            "select count(*)::int as count from schema_migrations where name = '999_failure.sql'",
          )
        ).rows[0].count,
      ).toBe(0);
      await migrate(pool);
    } finally {
      await rm(directory, { recursive: true });
    }
  });
});

describe("Agentplace deployment profile", () => {
  it("runs the Agentplace adapter through the authenticated HTTP API", async () => {
    const token = Buffer.alloc(32, 15).toString("hex");
    const published = buildApp(pool, {
      apiToken: token,
      now: () => Date.parse("2026-12-04T00:00:00Z"),
    });
    try {
      const local = await published.listen({ host: "127.0.0.1", port: 0 });
      const fetcher: typeof fetch = (url, init) =>
        fetch(new URL(new URL(String(url)).pathname, local), init);
      const config = { baseUrl: "https://hive.example:8443", token, fetcher };
      const input = {
        startsAt: body.startsAt,
        endsAt: body.endsAt,
        guestCount: 6,
        amenities: ["projector" as const],
      };
      const result = await searchHiveLavenderAvailability(input, config);
      expect(result.status).toBe("ok");
      if (result.status !== "ok")
        throw new Error("Expected a successful search");
      expect(
        result.spaces.map(({ id, hourlyRateMinor }) => [id, hourlyRateMinor]),
      ).toEqual([
        ["lavender-8", 5500],
        ["lavender-14", 8000],
      ]);
      expect(
        await searchHiveLavenderAvailability(
          { ...input, guestCount: 99 },
          config,
        ),
      ).toMatchObject({ status: "ok", spaces: [] });
    } finally {
      await published.close();
    }
  });

  it("limits only authenticated searches and resets the limit at the window boundary", async () => {
    const token = Buffer.alloc(32, 21).toString("hex");
    let time = Date.parse("2026-12-04T00:00:00Z");
    const published = buildApp(pool, { apiToken: token, now: () => time });
    const request = {
      method: "POST" as const,
      url: "/v1/availability/search",
      payload: body,
    };
    const authenticated = {
      ...request,
      headers: { authorization: `Bearer ${token}` },
    };
    try {
      for (let index = 0; index < 60; index += 1) {
        expect((await published.inject(request)).statusCode).toBe(401);
        expect((await published.inject(authenticated)).statusCode).toBe(200);
      }
      time += 59_001;
      const limited = await published.inject(authenticated);
      expect(limited.statusCode).toBe(429);
      expect(limited.headers["retry-after"]).toBe("1");
      expect(limited.json().error.code).toBe("RATE_LIMITED");
      expect((await published.inject(request)).statusCode).toBe(401);
      time += 999;
      expect((await published.inject(authenticated)).statusCode).toBe(200);
    } finally {
      await published.close();
    }
  });

  it("requires a valid server token and exposes only search", async () => {
    const token = Buffer.alloc(32, 21).toString("hex");
    const published = buildApp(pool, {
      apiToken: token,
      now: () => Date.parse("2026-12-04T00:00:00Z"),
    });
    try {
      const request = {
        method: "POST" as const,
        url: "/v1/availability/search",
        payload: body,
      };
      const missing = await published.inject(request);
      expect(missing.statusCode).toBe(401);
      expect(missing.headers["www-authenticate"]).toBe("Bearer");
      const wrong = await published.inject({
        ...request,
        headers: { authorization: "Bearer wrong" },
      });
      expect(wrong.statusCode).toBe(401);
      const valid = await published.inject({
        ...request,
        headers: { authorization: `Bearer ${token}` },
      });
      expect(valid.statusCode).toBe(200);
      expect(searchResponseSchema.parse(valid.json()).spaces).toHaveLength(2);
      for (const url of ["/health", "/ready", "/openapi.json"]) {
        expect((await published.inject(url)).statusCode).toBe(404);
      }
    } finally {
      await published.close();
    }
  });
});

describe("Browser demo bookings", () => {
  const details = {
    spaceId: "lavender-8",
    startsAt: "2026-12-07T09:00",
    endsAt: "2026-12-07T10:30",
    guestCount: "6",
  };
  function form(url: string, fields: Record<string, string>, cookie?: string) {
    return {
      method: "POST" as const,
      url,
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        ...(cookie ? { cookie } : {}),
      },
      payload: new URLSearchParams(fields).toString(),
    };
  }
  async function review(target = app) {
    const response = await target.inject(form("/demo/review", details));
    expect(response.statusCode).toBe(200);
    expect(response.body).toMatch(/82\.50/);
    expect(response.headers["cache-control"]).toBe("no-store");
    const cookie = String(response.headers["set-cookie"]).split(";")[0]!;
    const intentId = response.body.match(
      /name="intentId" value="([a-f0-9-]+)"/,
    )?.[1];
    expect(intentId).toBeDefined();
    return { cookie, intentId: intentId! };
  }
  it("loads a prefilled form without creating a review or reservation", async () => {
    const query = new URLSearchParams({
      spaceId: "lavender-8",
      startsAt: body.startsAt,
      endsAt: body.endsAt,
      guestCount: "6",
    });
    const response = await app.inject("/demo/book?" + query);
    expect(response.statusCode).toBe(200);
    expect(response.body).toContain('value="lavender-8" selected');
    expect(response.body).toContain('value="2026-12-07T09:00"');
    expect(
      (await pool.query("select id from demo_booking_intents")).rowCount,
    ).toBe(0);
    expect((await pool.query("select id from reservations")).rowCount).toBe(0);
  });
  it("requires the originating browser and commits exactly once on concurrent retries", async () => {
    const { intentId, cookie } = await review();
    const other = await review();
    expect((await pool.query("select id from reservations")).rowCount).toBe(0);
    expect(
      (await app.inject(form("/demo/confirm", { intentId }, other.cookie)))
        .statusCode,
    ).toBe(404);
    expect(
      (await app.inject(form("/demo/confirm", { intentId }))).statusCode,
    ).toBe(404);
    const [first, retry] = await Promise.all(
      [1, 2].map(() => app.inject(form("/demo/confirm", { intentId }, cookie))),
    );
    expect(first!.statusCode).toBe(200);
    expect(retry!.body).toEqual(first!.body);
    expect(first!.body).toContain("Demo booking confirmed");
    expect((await pool.query("select id from reservations")).rowCount).toBe(1);
    expect(
      (await search()).json().spaces.map((space: { id: string }) => space.id),
    ).toEqual(["lavender-14"]);
  });
  it("confirms only one of two competing reviews for the same room and time", async () => {
    const first = await review();
    const second = await review();
    const responses = await Promise.all(
      [first, second].map(({ intentId, cookie }) =>
        app.inject(form("/demo/confirm", { intentId }, cookie)),
      ),
    );
    expect(responses.map(({ statusCode }) => statusCode).sort()).toEqual([
      200, 409,
    ]);
    expect((await pool.query("select id from reservations")).rowCount).toBe(1);
  });
  it("rejects an expired review", async () => {
    let time = Date.parse("2026-12-04T00:00:00Z");
    const timed = buildApp(pool, { now: () => time });
    try {
      const { intentId, cookie } = await review(timed);
      time += 15 * 60_000;
      expect(
        (await timed.inject(form("/demo/confirm", { intentId }, cookie)))
          .statusCode,
      ).toBe(410);
    } finally {
      await timed.close();
    }
  });
  it("rejects a price change between review and confirmation", async () => {
    const { intentId, cookie } = await review();
    await pool.query(
      "update spaces set hourly_rate_minor = 5600 where id = 'lavender-8'",
    );
    try {
      expect(
        (await app.inject(form("/demo/confirm", { intentId }, cookie)))
          .statusCode,
      ).toBe(409);
    } finally {
      await pool.query(
        "update spaces set hourly_rate_minor = 5500 where id = 'lavender-8'",
      );
    }
  });
});

describe("Authenticated Agentplace demo booking", () => {
  it("rejects anonymous and changed quotes, and replays a confirmed request", async () => {
    const apiToken = "c".repeat(64);
    const published = buildApp(pool, {
      apiToken,
      demoBooking: true,
      now: () => Date.parse("2026-12-04T00:00:00Z"),
    });
    const selection = {
      requestId: "68eac206-f581-47ec-a50c-79ec5918d46b",
      sessionKey: "a".repeat(64),
      spaceId: "lavender-8",
      startsAt: body.startsAt,
      endsAt: body.endsAt,
      guestCount: 6,
      totalAmountMinor: 5500,
    };
    function book(patch: Partial<typeof selection> = {}, authorized = true) {
      return published.inject({
        method: "POST",
        url: "/v1/demo/book",
        payload: { ...selection, ...patch },
        headers: authorized ? { authorization: `Bearer ${apiToken}` } : {},
      });
    }
    try {
      expect((await book({}, false)).statusCode).toBe(401);
      expect((await book({ totalAmountMinor: 1 })).statusCode).toBe(409);
      const [first, retry] = await Promise.all([book(), book()]);
      expect(first.statusCode).toBe(200);
      expect(retry.json()).toEqual(first.json());
      expect(first.json().reference).toMatch(/^[0-9a-f-]{36}$/);
      expect((await book({ guestCount: 7 })).statusCode).toBe(409);
      expect((await book({ sessionKey: "b".repeat(64) })).statusCode).toBe(409);
      expect((await pool.query("select id from reservations")).rowCount).toBe(
        1,
      );
    } finally {
      await published.close();
    }
  });
});
