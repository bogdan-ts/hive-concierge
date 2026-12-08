import { randomBytes } from "node:crypto";
import type { FastifyInstance, FastifyReply } from "fastify";
import type { Pool } from "pg";
import { z } from "zod";
import { searchSchema } from "../availability/schema.js";
import { confirmDemoIntent, createDemoIntent } from "./booking.js";

const locationId = "hive-lavender";
const cookieName = "hive_demo";
const cookieValue = /^[a-f0-9]{64}$/;
const roomId = z.string().regex(/^[a-z0-9-]{1,80}$/);
const localDateTime = z.iso
  .datetime({ local: true, precision: -1 })
  .refine((value) => !value.endsWith("Z"));
const details = z.strictObject({
  spaceId: roomId,
  startsAt: localDateTime,
  endsAt: localDateTime,
  guestCount: z.coerce.number().int().min(1).max(100),
});
const confirmInput = z.strictObject({ intentId: z.uuid() });

const escape = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const formatTime = new Intl.DateTimeFormat("en-SG", {
  timeZone: "Asia/Singapore",
  dateStyle: "medium",
  timeStyle: "short",
});
const formatPrice = new Intl.NumberFormat("en-SG", {
  currency: "SGD",
  style: "currency",
});
const back = '<p><a href="/demo/book">Start a new demo booking</a></p>';

function page(
  reply: FastifyReply,
  status: number,
  title: string,
  content: string,
) {
  return reply
    .code(status)
    .header("cache-control", "no-store")
    .header("referrer-policy", "no-referrer")
    .header("x-content-type-options", "nosniff")
    .header(
      "content-security-policy",
      "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
    )
    .type("text/html; charset=utf-8")
    .send(`<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} | Hive Concierge</title>
<style>
body{margin:0;background:#f7f5f0;color:#22231f;font:1rem/1.55 system-ui,sans-serif}main{max-width:36rem;margin:clamp(1rem,8vw,5rem) auto;padding:clamp(1.25rem,5vw,2.75rem);background:white;border:1px solid #deded4;border-radius:1rem}
h1{margin-top:0;line-height:1.1}label{display:block;margin:1rem 0}input,select,button{display:block;box-sizing:border-box;width:100%;padding:.65rem;font:inherit;border:1px solid #74766a;border-radius:.35rem}button{background:#263f34;color:white;cursor:pointer}a{color:#263f34}code{overflow-wrap:anywhere}
</style></head><body><main><h1>${title}</h1>
<p>Unofficial Hive Lavender demo. This uses synthetic inventory and creates a demo booking only.</p>
${content}</main></body></html>`);
}

function readSession(header: string | undefined) {
  const value = header
    ?.split(";")
    .map((cookie) => cookie.trim())
    .find((cookie) => cookie.startsWith(`${cookieName}=`))
    ?.slice(cookieName.length + 1);
  return value && cookieValue.test(value) ? value : undefined;
}

function prefill(value: unknown) {
  if (typeof value !== "string" || value.length > 40) return "";
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp) || Math.abs(timestamp) > 8e15) return "";
  return new Date(timestamp + 8 * 3_600_000).toISOString().slice(0, 16);
}

export function registerDemoBooking(
  app: FastifyInstance,
  pool: Pool,
  now: () => number,
  secureCookie: boolean,
) {
  let windowEnds = 0;
  let attempts = 0;
  async function limit(_request: unknown, reply: FastifyReply) {
    const time = now();
    if (time >= windowEnds) {
      windowEnds = time + 60_000;
      attempts = 0;
    }
    if (++attempts > 60) {
      reply.header(
        "retry-after",
        String(Math.ceil((windowEnds - time) / 1000)),
      );
      return page(reply, 429, "Try again shortly", back);
    }
  }

  void app.register(async (booking) => {
    booking.addContentTypeParser(
      "application/x-www-form-urlencoded",
      { parseAs: "string", bodyLimit: 2048 },
      (_request, body, done) => {
        const params = new URLSearchParams(body as string);
        const values = Object.fromEntries(params);
        done(null, Object.keys(values).length === params.size ? values : null);
      },
    );

    booking.get("/demo/book", { onRequest: limit }, async (request, reply) => {
      const query = (request.query ?? {}) as Record<string, unknown>;
      const rooms = await pool.query<{ id: string; name: string }>(
        "select id, name from spaces where location_id = $1 and active order by capacity, id",
        [locationId],
      );
      const guestCount =
        typeof query.guestCount === "string" &&
        /^([1-9][0-9]?|100)$/.test(query.guestCount)
          ? query.guestCount
          : "";
      const options = rooms.rows
        .map(
          ({ id, name }) =>
            `<option value="${escape(id)}"${query.spaceId === id ? " selected" : ""}>${escape(name)}</option>`,
        )
        .join("");
      return page(
        reply,
        200,
        "Review a demo booking",
        `<form action="/demo/review" method="post">
<label>Room<select name="spaceId" required><option value="">Choose a room</option>${options}</select></label>
<label>Start (Singapore time)<input name="startsAt" type="datetime-local" step="1800" required value="${escape(prefill(query.startsAt))}"></label>
<label>End (Singapore time)<input name="endsAt" type="datetime-local" step="1800" required value="${escape(prefill(query.endsAt))}"></label>
<label>Guests<input name="guestCount" type="number" min="1" max="100" required value="${guestCount}"></label>
<button>Review availability and price</button></form>`,
      );
    });

    booking.post(
      "/demo/review",
      { onRequest: limit },
      async (request, reply) => {
        const form = details.safeParse(request.body);
        if (!form.success)
          return page(reply, 400, "Check your booking details", back);
        const input = searchSchema.safeParse({
          locationId,
          startsAt: `${form.data.startsAt}:00+08:00`,
          endsAt: `${form.data.endsAt}:00+08:00`,
          guestCount: form.data.guestCount,
        });
        const time = now();
        if (
          !input.success ||
          Date.parse(input.data.startsAt) <= time ||
          Date.parse(input.data.endsAt) > time + 90 * 86_400_000
        ) {
          return page(
            reply,
            400,
            "Check your booking times",
            "<p>Choose a future period within 90 days, from 30 minutes to eight hours, in 30-minute increments.</p>" +
              back,
          );
        }
        const session =
          readSession(request.headers.cookie) ??
          randomBytes(32).toString("hex");
        const intent = await createDemoIntent(
          pool,
          input.data,
          form.data.spaceId,
          session,
          time,
        );
        if (!intent)
          return page(
            reply,
            409,
            "Room unavailable",
            "<p>Try another room or time.</p>" + back,
          );
        reply.header(
          "set-cookie",
          `${cookieName}=${session}; Path=/demo; HttpOnly; SameSite=Strict; Max-Age=86400${secureCookie ? "; Secure" : ""}`,
        );
        return page(
          reply,
          200,
          "Confirm your demo booking",
          `<dl>
<dt>Room</dt><dd>${escape(intent.space_name)}</dd>
<dt>Singapore time</dt><dd>${formatTime.format(intent.starts_at)} to ${formatTime.format(intent.ends_at)}</dd>
<dt>Guests</dt><dd>${intent.guest_count}</dd>
<dt>Total before GST</dt><dd>${formatPrice.format(intent.total_amount_minor / 100)}</dd></dl>
<p>Availability can change before you confirm. This review expires in 15 minutes.</p>
<form action="/demo/confirm" method="post"><input type="hidden" name="intentId" value="${intent.id}">
<button>Confirm demo booking</button></form>`,
        );
      },
    );

    booking.post(
      "/demo/confirm",
      { onRequest: limit },
      async (request, reply) => {
        const input = confirmInput.safeParse(request.body);
        const session = readSession(request.headers.cookie);
        if (!input.success || !session)
          return page(reply, 404, "Booking review not found", back);
        const result = await confirmDemoIntent(
          pool,
          input.data.intentId,
          session,
          now,
        );
        switch (result.status) {
          case "missing":
            return page(reply, 404, "Booking review not found", back);
          case "expired":
            return page(reply, 410, "Booking review expired", back);
          case "conflict":
            return page(reply, 409, "Room availability or price changed", back);
          case "confirmed":
            return page(
              reply,
              200,
              "Demo booking confirmed",
              `<p>${escape(result.intent.space_name)}</p>
<p>Demo booking reference <code>${result.reference}</code></p>` + back,
            );
        }
      },
    );
  });
}
