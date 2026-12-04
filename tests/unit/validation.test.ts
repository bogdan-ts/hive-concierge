import { readFile } from "node:fs/promises";
import { openapi } from "../../src/contracts.js";
import { describe, it, expect } from "vitest";
import { searchSchema } from "../../src/modules/availability/schema.js";
import { readConfig } from "../../src/config.js";
const valid = {
  locationId: "hive-lavender",
  startsAt: "2026-12-07T09:00:00+08:00",
  endsAt: "2026-12-07T10:00:00+08:00",
  guestCount: 6,
};
describe("Search validation", () => {
  it("accepts explicit offsets and defaults amenities", () =>
    expect(searchSchema.parse(valid).amenities).toEqual([]));
  it.each([
    { guestCount: "6" },
    { guestCount: 0 },
    { guestCount: 101 },
    { guestCount: 1.5 },
    { startsAt: "2026-12-07T09:00:00" },
    { startsAt: "2026-02-30T09:00:00Z" },
    { startsAt: "2026-12-07T09:15:00+08:00" },
    { endsAt: valid.startsAt },
    { endsAt: "2026-12-07T08:00:00+08:00" },
    { endsAt: "2026-12-07T17:30:00+08:00" },
    { amenities: ["unverified"] },
    { locationId: "'; drop table spaces;--" },
    { unexpected: true },
  ])("rejects invalid input %j", (patch) =>
    expect(searchSchema.safeParse({ ...valid, ...patch }).success).toBe(false),
  );
  it("requires a PostgreSQL URL", () =>
    expect(() =>
      readConfig({ DATABASE_URL: "https://example.com" }),
    ).toThrow());
});

it("keeps the checked-in OpenAPI snapshot current", async () => {
  expect(
    JSON.parse(
      await readFile(
        new URL("../../docs/openapi.json", import.meta.url),
        "utf8",
      ),
    ),
  ).toEqual(openapi);
});

it("rejects a missing or malformed deployment token", () => {
  const env = {
    DATABASE_URL: "postgres://localhost/hive",
    API_MODE: "agentplace",
  };
  expect(() => readConfig(env)).toThrow();
  expect(() => readConfig({ ...env, AGENTPLACE_API_TOKEN: "weak" })).toThrow();
});
