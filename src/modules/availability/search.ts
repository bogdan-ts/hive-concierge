import type { Pool } from "pg";
import type { SearchInput } from "./schema.js";
export interface AvailableSpace {
  id: string;
  name: string;
  capacity: number;
  amenities: string[];
  hourlyRateMinor: number;
  currency: "SGD";
}
const availabilityQuery = `
    select s.id, s.name, s.capacity, s.amenities,
           s.hourly_rate_minor as "hourlyRateMinor", s.currency
    from spaces s
    join locations l on l.id = s.location_id
    join business_hours h on h.location_id = l.id
      and h.iso_weekday = extract(isodow from $2::timestamptz at time zone l.timezone)
    where s.active and s.location_id = $1 and s.capacity >= $4
      and s.amenities @> $5::text[]
      and ($2::timestamptz at time zone l.timezone)::date = ($3::timestamptz at time zone l.timezone)::date
      and ($2::timestamptz at time zone l.timezone)::time >= h.opens_at
      and ($3::timestamptz at time zone l.timezone)::time <= h.closes_at
      and not exists (
        select 1 from reservations r where r.space_id = s.id and r.status = 'confirmed'
        and r.period && tstzrange($2::timestamptz, $3::timestamptz, '[)')
      )
    order by s.hourly_rate_minor, s.capacity, s.id
`;

export async function checkAvailabilityReadiness(pool: Pool) {
  // PostgreSQL still resolves relations and checks privileges with LIMIT 0.
  await pool.query(availabilityQuery + "limit 0", [null, null, null, null, []]);
}

export async function searchAvailability(
  pool: Pick<Pool, "query">,
  input: SearchInput,
) {
  const result = await pool.query<AvailableSpace>(
    availabilityQuery + "limit 50",
    [
      input.locationId,
      input.startsAt,
      input.endsAt,
      input.guestCount,
      input.amenities,
    ],
  );
  const halfHours =
    (Date.parse(input.endsAt) - Date.parse(input.startsAt)) / 1_800_000;
  return result.rows.map((space) => ({
    ...space,
    totalAmountMinor: Math.floor((space.hourlyRateMinor * halfHours + 1) / 2),
  }));
}
