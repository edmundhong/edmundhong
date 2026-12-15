-- Private to the journal function. No browser or Data API roles receive grants.
create table public.journal_editor (
  singleton boolean primary key default true check (singleton),
  user_id uuid not null unique references neon_auth."user"(id) on delete cascade
);
create table public.postcards (
  id uuid primary key,
  place text not null check (char_length(trim(place)) between 1 and 80),
  country text not null check (char_length(trim(country)) between 1 and 80),
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  taken_on date not null,
  story text not null default '' check (char_length(story) <= 1200),
  photos uuid[] not null check (cardinality(photos) between 1 and 12),
  published boolean not null default false,
  revision uuid not null default gen_random_uuid(),
  created_at timestamptz not null default now(),
  check (not published or char_length(trim(story)) > 0)
);
create index postcards_by_date on public.postcards(taken_on desc, created_at desc, id);
alter table public.postcards enable row level security;
alter table public.journal_editor enable row level security;
revoke all on public.postcards, public.journal_editor from public;
