import { createHash, timingSafeEqual } from "node:crypto";
import { chatBookingSchema, openapi } from "./contracts.js";
import Fastify from "fastify";
import { ZodError } from "zod";
import type { Pool } from "pg";
import { bookFromAgent } from "./modules/demo-booking/booking.js";
import { registerDemoBooking } from "./modules/demo-booking/routes.js";
import { searchSchema } from "./modules/availability/schema.js";
import {
  checkAvailabilityReadiness,
  searchAvailability,
} from "./modules/availability/search.js";
function digest(value: string) {
  return createHash("sha256").update(value).digest();
}
const searchWindowMs = 60_000;
const searchesPerWindow = 60;

export const demoNotice =
  "Unofficial demo. Availability is synthetic. Prices are reference hourly rates before GST. No real booking is made.";
export function buildApp(
  pool: Pool,
  options: {
    now?: () => number;
    logLevel?: string;
    apiToken?: string | undefined;
    demoBooking?: boolean | undefined;
  } = {},
) {
  const now = options.now ?? Date.now;
  let windowEndsAt = 0;
  let windowRequests = 0;
  const app = Fastify({
    logger: options.logLevel
      ? {
          level: options.logLevel,
          redact: ["req.headers.authorization", "req.headers.cookie"],
        }
      : false,
    bodyLimit: 16384,
    requestTimeout: 10000,
  });
  app.setErrorHandler((error, request, reply) => {
    const invalid = error instanceof ZodError;
    const httpStatus =
      error instanceof Error &&
      "statusCode" in error &&
      typeof error.statusCode === "number"
        ? error.statusCode
        : 503;
    const status = invalid
      ? 400
      : httpStatus >= 400 && httpStatus < 500
        ? httpStatus
        : 503;
    if (status === 503)
      request.log.error(
        { errorName: error instanceof Error ? error.name : "UnknownError" },
        "Request failed",
      );
    return reply.code(status).send({
      error: {
        code:
          invalid || status === 400
            ? "VALIDATION_ERROR"
            : status === 503
              ? "SERVICE_UNAVAILABLE"
              : "REQUEST_ERROR",
        message:
          status === 503
            ? "Service temporarily unavailable"
            : "Request rejected",
        requestId: request.id,
      },
    });
  });
  app.setNotFoundHandler((request, reply) =>
    reply.code(404).send({
      error: {
        code: "NOT_FOUND",
        message: "Route not found",
        requestId: request.id,
      },
    }),
  );
  const demoBooking = options.demoBooking ?? options.apiToken === undefined;
  if (options.apiToken === undefined) {
    app.get("/openapi.json", async () => openapi);
    app.get("/health", async () => ({ status: "ok" }));
    app.get("/ready", async (_request, reply) => {
      try {
        const result = await pool.query<{ ready: boolean }>(
          "select count(*) = cardinality($1::text[]) as ready from schema_migrations where name = any($1)",
          [
            demoBooking
              ? [
                  "001_initial.sql",
                  "002_demo_booking_intents.sql",
                  "003_chat_booking_idempotency.sql",
                ]
              : ["001_initial.sql"],
          ],
        );
        if (!result.rows[0]?.ready) throw new Error("Schema not ready");
        await checkAvailabilityReadiness(pool);
        return { status: "ready" };
      } catch {
        return reply.code(503).send({ status: "not_ready" });
      }
    });
  }
  if (demoBooking) {
    registerDemoBooking(app, pool, now, options.apiToken !== undefined);
  }
  const expectedToken =
    options.apiToken && digest(`Bearer ${options.apiToken}`);
  const authenticateAndLimit: import("fastify").onRequestAsyncHookHandler =
    async (request, reply) => {
      if (!expectedToken) return;
      const authorization = request.headers.authorization ?? "";
      if (!timingSafeEqual(digest(authorization), expectedToken)) {
        return reply
          .header("www-authenticate", "Bearer")
          .code(401)
          .send({
            error: {
              code: "UNAUTHORIZED",
              message: "Valid bearer token required",
              requestId: request.id,
            },
          });
      }
      const time = now();
      if (time >= windowEndsAt) {
        windowEndsAt = time + searchWindowMs;
        windowRequests = 0;
      }
      if (windowRequests >= searchesPerWindow) {
        return reply
          .header(
            "retry-after",
            String(Math.ceil((windowEndsAt - time) / 1000)),
          )
          .code(429)
          .send({
            error: {
              code: "RATE_LIMITED",
              message: "Search limit reached. Try again shortly.",
              requestId: request.id,
            },
          });
      }
      windowRequests += 1;
    };
  if (demoBooking && expectedToken) {
    app.post(
      "/v1/demo/book",
      { onRequest: authenticateAndLimit },
      async (request, reply) => {
        const { startsAt, endsAt, guestCount, ...choice } =
          chatBookingSchema.parse(request.body);
        const input = searchSchema.parse({
          locationId: "hive-lavender",
          startsAt,
          endsAt,
          guestCount,
        });
        const time = now();
        if (
          Date.parse(input.startsAt) <= time ||
          Date.parse(input.endsAt) > time + 90 * 86400000
        ) {
          return reply.code(400).send({
            error: {
              code: "VALIDATION_ERROR",
              message: "Search must be in the future and end within 90 days",
              requestId: request.id,
            },
          });
        }
        const result = await bookFromAgent(pool, input, choice, now);
        if (result.status === "confirmed")
          return { demo: true, reference: result.reference };
        return reply.code(409).send({
          error: {
            code: "BOOKING_CONFLICT",
            message: "Room availability or price changed",
            requestId: request.id,
          },
        });
      },
    );
  }
  app.post(
    "/v1/availability/search",
    { onRequest: authenticateAndLimit },
    async (request, reply) => {
      const input = searchSchema.parse(request.body);
      const time = now();
      if (
        Date.parse(input.startsAt) <= time ||
        Date.parse(input.endsAt) > time + 90 * 86400000
      )
        return reply.code(400).send({
          error: {
            code: "VALIDATION_ERROR",
            message: "Search must be in the future and end within 90 days",
            requestId: request.id,
          },
        });
      const search = {
        ...input,
        startsAt: new Date(input.startsAt).toISOString().replace(".000Z", "Z"),
        endsAt: new Date(input.endsAt).toISOString().replace(".000Z", "Z"),
      };
      return {
        demo: true,
        notice: demoNotice,
        search,
        spaces: await searchAvailability(pool, search),
      };
    },
  );
  return app;
}
