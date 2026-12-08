import { describe, expect, it, vi } from "vitest";
import { searchHiveLavenderAvailability } from "../../agent/search-availability.js";

const input = {
  startsAt: "2026-12-07T09:00:00+08:00",
  endsAt: "2026-12-07T10:00:00+08:00",
  guestCount: 6,
};
const config = { baseUrl: "https://hive.example:8443", token: "a".repeat(64) };
const notice = "Unofficial demo.";
const room = {
  id: "lavender-8",
  name: "Demo 8-seat meeting room",
  capacity: 8,
  amenities: ["projector", "wifi"],
  hourlyRateMinor: 5500,
  totalAmountMinor: 5500,
  currency: "SGD",
};

describe("Agentplace search adapter", () => {
  it("sends a bounded authenticated request and returns only card data", async () => {
    const fetcher = vi.fn<typeof fetch>(async () =>
      Response.json({
        demo: true,
        notice,
        search: input,
        spaces: [{ ...room, internal: "private" }],
      }),
    );

    expect(
      await searchHiveLavenderAvailability(input, { ...config, fetcher }),
    ).toEqual({
      status: "ok",
      demo: true,
      notice,
      spaces: [room],
    });
    const [url, options] = fetcher.mock.calls[0] ?? [];
    expect(String(url)).toBe(
      "https://hive.example:8443/v1/availability/search",
    );
    expect(options).toMatchObject({
      method: "POST",
      headers: {
        authorization: `Bearer ${config.token}`,
        "content-type": "application/json",
      },
      redirect: "error",
      signal: expect.any(AbortSignal),
    });
    expect(JSON.parse(String(options?.body))).toEqual({
      ...input,
      locationId: "hive-lavender",
    });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("returns a successful empty result without inventing rooms", async () => {
    const fetcher = async () =>
      Response.json({ demo: true, notice, spaces: [] });
    expect(
      await searchHiveLavenderAvailability(input, { ...config, fetcher }),
    ).toEqual({
      status: "ok",
      demo: true,
      notice,
      spaces: [],
    });
  });

  it.each([400, 401, 429, 503])(
    "maps HTTP %s without passing the error body to the agent",
    async (status) => {
      const fetcher = async () =>
        Response.json({ message: "internal error" }, { status });
      expect(
        await searchHiveLavenderAvailability(input, { ...config, fetcher }),
      ).toEqual({
        status: status === 400 ? "invalid_input" : "unavailable",
      });
    },
  );

  it("recovers on a later search after upstream unavailability", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        Response.json({ internal: "private" }, { status: 503 }),
      )
      .mockResolvedValueOnce(
        Response.json({ demo: true, notice, spaces: [room] }),
      );
    const setup = { ...config, fetcher };

    expect(await searchHiveLavenderAvailability(input, setup)).toEqual({
      status: "unavailable",
    });
    expect(await searchHiveLavenderAvailability(input, setup)).toEqual({
      status: "ok",
      demo: true,
      notice,
      spaces: [room],
    });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("maps an aborted request to unavailable", async () => {
    const fetcher = async () => {
      throw new DOMException("Aborted", "TimeoutError");
    };
    expect(
      await searchHiveLavenderAvailability(input, { ...config, fetcher }),
    ).toEqual({ status: "unavailable" });
  });

  it.each([
    { demo: true, notice, spaces: [{ ...room, hourlyRateMinor: "5500" }] },
    { demo: true, notice, spaces: [{ ...room, totalAmountMinor: 0 }] },
    { demo: false, notice, spaces: [room] },
    { demo: true, notice: "", spaces: [room] },
  ])("rejects an invalid successful response", async (body) => {
    const fetcher = async () => Response.json(body);
    expect(
      await searchHiveLavenderAvailability(input, { ...config, fetcher }),
    ).toEqual({ status: "unavailable" });
  });

  it.each([
    { token: undefined },
    { baseUrl: "http://hive.example" },
    { baseUrl: "https://hive.example/other" },
    { baseUrl: "https://user:password@hive.example" },
  ])(
    "fails closed without making a request when configuration is invalid",
    async (patch) => {
      const fetcher = vi.fn<typeof fetch>();
      expect(
        await searchHiveLavenderAvailability(input, {
          ...config,
          ...patch,
          fetcher,
        }),
      ).toEqual({ status: "unavailable" });
      expect(fetcher).not.toHaveBeenCalled();
    },
  );
});
