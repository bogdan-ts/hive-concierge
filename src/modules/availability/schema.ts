import { z } from "zod";
export const amenities = [
  "wifi",
  "whiteboard",
  "projector",
  "display",
] as const;
export const searchSchema = z
  .strictObject({
    locationId: z
      .string()
      .min(1)
      .max(80)
      .regex(/^[a-z0-9-]+$/),
    startsAt: z.iso.datetime({ offset: true, precision: 0 }),
    endsAt: z.iso.datetime({ offset: true, precision: 0 }),
    guestCount: z.number().int().min(1).max(100),
    amenities: z.array(z.enum(amenities)).max(4).default([]),
  })
  .superRefine((v, ctx) => {
    const start = Date.parse(v.startsAt),
      end = Date.parse(v.endsAt);
    if (
      end <= start ||
      end - start > 8 * 3600000 ||
      (end - start) % 1800000 !== 0
    )
      ctx.addIssue({
        code: "custom",
        path: ["endsAt"],
        message:
          "Duration must be 30 minutes to 8 hours in 30-minute increments",
      });
    if (start % 1800000 !== 0)
      ctx.addIssue({
        code: "custom",
        path: ["startsAt"],
        message: "Start must align to a 30-minute UTC boundary",
      });
  });
export type SearchInput = z.infer<typeof searchSchema>;
