import { z } from "zod";
import { searchSchema } from "./modules/availability/schema.js";
export const chatBookingSchema = z.strictObject({
  requestId: z.uuid(),
  sessionKey: z.string().regex(/^[a-f0-9]{64}$/),
  spaceId: z.string().regex(/^[a-z0-9-]{1,80}$/),
  startsAt: z.iso.datetime({ offset: true, precision: 0 }),
  endsAt: z.iso.datetime({ offset: true, precision: 0 }),
  guestCount: z.number().int().min(1).max(100),
  totalAmountMinor: z.number().int().positive().max(8_000_000),
});

export const searchResponseSchema = z.strictObject({
  demo: z.literal(true),
  notice: z.string(),
  search: searchSchema,
  spaces: z.array(
    z.strictObject({
      id: z.string(),
      name: z.string(),
      capacity: z.number().int(),
      amenities: z.array(z.string()),
      hourlyRateMinor: z.number().int().positive(),
      totalAmountMinor: z
        .number()
        .int()
        .positive()
        .describe(
          "Reference total for the requested interval, before GST, in SGD cents.",
        ),
      currency: z.literal("SGD"),
    }),
  ),
});
const jsonSchema = (schema: z.ZodType) =>
  z.toJSONSchema(schema, { io: "input" });
const error = {
  type: "object",
  required: ["error"],
  properties: {
    error: {
      type: "object",
      required: ["code", "message", "requestId"],
      properties: {
        code: { type: "string" },
        message: { type: "string" },
        requestId: { type: "string" },
      },
    },
  },
};
export const openapi = {
  openapi: "3.1.0",
  info: {
    title: "Hive Concierge Demo API",
    version: "0.1.0",
    description:
      "Unofficial demo; synthetic availability; no real reservations.",
  },
  components: {
    securitySchemes: { agentplaceToken: { type: "http", scheme: "bearer" } },
  },
  paths: {
    "/health": {
      get: {
        summary: "Process liveness",
        responses: {
          "200": {
            description: "Process is alive",
            content: {
              "application/json": {
                schema: jsonSchema(z.object({ status: z.literal("ok") })),
              },
            },
          },
        },
      },
    },
    "/ready": {
      get: {
        summary: "Database and migration readiness",
        description:
          "Checks the enabled migrations and access to the availability query.",
        responses: {
          "200": {
            description: "Ready",
            content: {
              "application/json": {
                schema: jsonSchema(z.object({ status: z.literal("ready") })),
              },
            },
          },
          "503": {
            description: "Database or schema unavailable",
            content: {
              "application/json": {
                schema: jsonSchema(
                  z.object({ status: z.literal("not_ready") }),
                ),
              },
            },
          },
        },
      },
    },
    "/v1/demo/book": {
      post: {
        summary: "Confirm a demo booking from the trusted Agentplace server",
        description:
          "Enabled with the deployed demo booking profile. The adapter must verify the raw customer command and selection before calling this operation.",
        security: [{ agentplaceToken: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": { schema: jsonSchema(chatBookingSchema) },
          },
        },
        responses: {
          "200": {
            description: "Confirmed or replayed demo booking",
            content: {
              "application/json": {
                schema: jsonSchema(
                  z.strictObject({
                    demo: z.literal(true),
                    reference: z.uuid(),
                  }),
                ),
              },
            },
          },
          "400": {
            description: "Invalid request",
            content: { "application/json": { schema: error } },
          },
          "401": {
            description: "Bearer token required",
            content: { "application/json": { schema: error } },
          },
          "409": {
            description: "Price, availability or selection changed",
            content: { "application/json": { schema: error } },
          },
          "429": {
            description: "Authenticated request limit reached",
            content: { "application/json": { schema: error } },
          },
          "503": {
            description: "Temporarily unavailable",
            content: { "application/json": { schema: error } },
          },
        },
      },
    },
    "/v1/availability/search": {
      post: {
        security: [{ agentplaceToken: [] }, {}],
        summary: "Search synthetic availability",
        description:
          "Explicit timezone offset required. Future start aligned to 30 minutes UTC; duration 30 minutes to 8 hours in 30-minute increments; end within 90 days. Entire interval must fit one local business day. Unknown locations yield an empty list. Maximum 50 results. Hourly rates and interval totals are before GST. Totals round half up to the nearest cent. Agentplace mode requires a bearer token for this JSON operation. The separate browser booking flow is documented in the README.",
        requestBody: {
          required: true,
          content: { "application/json": { schema: jsonSchema(searchSchema) } },
        },
        responses: {
          "200": {
            description: "Demo availability snapshot",
            content: {
              "application/json": { schema: jsonSchema(searchResponseSchema) },
            },
          },
          "401": {
            description: "Missing or invalid bearer token in Agentplace mode",
            content: { "application/json": { schema: error } },
          },
          "429": {
            description:
              "Authenticated search limit reached in Agentplace mode",
            headers: {
              "Retry-After": {
                description: "Seconds until the current limit window ends",
                schema: { type: "integer", minimum: 1 },
              },
            },
            content: { "application/json": { schema: error } },
          },
          ...Object.fromEntries(
            ["400", "413", "415", "503"].map((code) => [
              code,
              {
                description:
                  code === "503"
                    ? "Temporarily unavailable"
                    : "Request rejected",
                content: { "application/json": { schema: error } },
              },
            ]),
          ),
        },
      },
    },
  },
};
