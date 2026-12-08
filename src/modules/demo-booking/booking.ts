import { createHash } from "node:crypto";
import type { Pool } from "pg";
import type { SearchInput } from "../availability/schema.js";
import { searchAvailability } from "../availability/search.js";

interface Intent {
  id: string;
  space_id: string;
  space_name: string;
  starts_at: Date;
  ends_at: Date;
  guest_count: number;
  total_amount_minor: number;
  expires_at: Date;
  reservation_id: string | null;
}

const sessionDigest = (session: string) =>
  createHash("sha256").update(session).digest("hex");

export async function createDemoIntent(
  pool: Pool,
  input: SearchInput,
  spaceId: string,
  session: string,
  now: number,
) {
  const space = (await searchAvailability(pool, input)).find(
    (available) => available.id === spaceId,
  );
  if (!space) return;
  const result = await pool.query<Intent>(
    `insert into demo_booking_intents
       (session_digest, space_id, space_name, starts_at, ends_at, guest_count, total_amount_minor, expires_at)
     values ($1, $2, $3, $4, $5, $6, $7, $8)
     returning id, space_id, space_name, starts_at, ends_at, guest_count, total_amount_minor, expires_at, reservation_id`,
    [
      sessionDigest(session),
      space.id,
      space.name,
      input.startsAt,
      input.endsAt,
      input.guestCount,
      space.totalAmountMinor,
      new Date(now + 15 * 60_000),
    ],
  );
  return result.rows[0];
}

export async function confirmDemoIntent(
  pool: Pool,
  intentId: string,
  session: string,
  now: () => number,
) {
  const client = await pool.connect();
  try {
    await client.query("begin");
    const result = await client.query<Intent>(
      `select id, space_id, space_name, starts_at, ends_at, guest_count, total_amount_minor, expires_at, reservation_id
       from demo_booking_intents where id = $1 and session_digest = $2 for update`,
      [intentId, sessionDigest(session)],
    );
    const intent = result.rows[0];
    if (!intent) {
      await client.query("rollback");
      return { status: "missing" } as const;
    }
    if (intent.reservation_id) {
      await client.query("commit");
      return {
        status: "confirmed",
        intent,
        reference: intent.reservation_id,
      } as const;
    }
    const time = now();
    if (+intent.expires_at <= time || +intent.starts_at <= time) {
      await client.query("rollback");
      return { status: "expired" } as const;
    }
    const spaces = await searchAvailability(client, {
      locationId: "hive-lavender",
      startsAt: intent.starts_at.toISOString(),
      endsAt: intent.ends_at.toISOString(),
      guestCount: intent.guest_count,
      amenities: [],
    });
    if (
      !spaces.some(
        (space) =>
          space.id === intent.space_id &&
          space.totalAmountMinor === intent.total_amount_minor,
      )
    ) {
      await client.query("rollback");
      return { status: "conflict" } as const;
    }
    const reservation = await client.query<{ id: string }>(
      `insert into reservations (space_id, starts_at, ends_at)
       values ($1, $2, $3) returning id`,
      [intent.space_id, intent.starts_at, intent.ends_at],
    );
    const reference = reservation.rows[0]!.id;
    await client.query(
      "update demo_booking_intents set reservation_id = $1 where id = $2",
      [reference, intentId],
    );
    await client.query("commit");
    return { status: "confirmed", intent, reference } as const;
  } catch (error) {
    await client.query("rollback");
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "23P01"
    ) {
      return { status: "conflict" } as const;
    }
    throw error;
  } finally {
    client.release();
  }
}

export async function bookFromAgent(
  pool: Pool,
  input: SearchInput,
  choice: {
    requestId: string;
    sessionKey: string;
    spaceId: string;
    totalAmountMinor: number;
  },
  now: () => number,
) {
  const digest = sessionDigest(choice.sessionKey);
  const find = async () =>
    (
      await pool.query<Intent>(
        `select id, space_id, space_name, starts_at, ends_at, guest_count, total_amount_minor, expires_at, reservation_id
     from demo_booking_intents where session_digest = $1 and chat_request_id = $2`,
        [digest, choice.requestId],
      )
    ).rows[0];
  let intent = await find();
  if (!intent) {
    const space = (await searchAvailability(pool, input)).find(
      (entry) => entry.id === choice.spaceId,
    );
    if (space?.totalAmountMinor === choice.totalAmountMinor) {
      await pool.query(
        `insert into demo_booking_intents
           (session_digest, space_id, space_name, starts_at, ends_at, guest_count, total_amount_minor, expires_at, chat_request_id)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         on conflict (session_digest, chat_request_id) do nothing`,
        [
          digest,
          space.id,
          space.name,
          input.startsAt,
          input.endsAt,
          input.guestCount,
          space.totalAmountMinor,
          new Date(now() + 15 * 60_000),
          choice.requestId,
        ],
      );
    }
    intent = await find();
  }
  if (
    !intent ||
    intent.space_id !== choice.spaceId ||
    +intent.starts_at !== Date.parse(input.startsAt) ||
    +intent.ends_at !== Date.parse(input.endsAt) ||
    intent.guest_count !== input.guestCount ||
    intent.total_amount_minor !== choice.totalAmountMinor
  ) {
    return { status: "conflict" } as const;
  }
  return confirmDemoIntent(pool, intent.id, choice.sessionKey, now);
}
