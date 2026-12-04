create extension if not exists btree_gist;

create table locations (
  id text primary key,
  name text not null,
  address text not null,
  timezone text not null,
  source_url text not null,
  source_checked_on date not null,
  is_demo boolean not null default true check (is_demo)
);

create table spaces (
  id text primary key,
  location_id text not null references locations(id),
  name text not null,
  capacity integer not null check (capacity between 1 and 100),
  amenities text[] not null default '{}',
  hourly_rate_minor integer not null check (hourly_rate_minor > 0 and hourly_rate_minor <= 1000000),
  currency text not null default 'SGD' check (currency = 'SGD'),
  active boolean not null default true
);
create index spaces_location_capacity_idx on spaces(location_id, capacity) where active;

create table business_hours (
  location_id text not null references locations(id),
  iso_weekday integer not null check (iso_weekday between 1 and 7),
  opens_at time not null,
  closes_at time not null,
  primary key (location_id, iso_weekday),
  check (opens_at < closes_at)
);

-- Intents will be introduced with the confirmation workflow. No intent holds inventory.
-- This table supports imported demo blocks now and intent-backed bookings later.
create table reservations (
  id uuid primary key default gen_random_uuid(),
  space_id text not null references spaces(id),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'confirmed' check (status in ('confirmed', 'cancelled')),
  period tstzrange generated always as (tstzrange(starts_at, ends_at, '[)')) stored,
  check (isfinite(starts_at) and isfinite(ends_at)),
  check (starts_at < ends_at and ends_at - starts_at <= interval '8 hours'),
  exclude using gist (space_id with =, period with &&) where (status = 'confirmed')
);
