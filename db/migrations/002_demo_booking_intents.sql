create table demo_booking_intents (
  id uuid primary key default gen_random_uuid(),
  session_digest text not null check (session_digest ~ '^[0-9a-f]{64}$'),
  space_id text not null references spaces(id),
  space_name text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  guest_count integer not null check (guest_count between 1 and 100),
  total_amount_minor integer not null check (total_amount_minor > 0),
  expires_at timestamptz not null,
  reservation_id uuid unique references reservations(id),
  check (isfinite(starts_at) and isfinite(ends_at) and isfinite(expires_at)),
  check (starts_at < ends_at and ends_at - starts_at <= interval '8 hours')
);
