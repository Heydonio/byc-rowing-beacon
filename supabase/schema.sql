-- ---------------------------------------------------------------------------
-- Barry Yacht Club rowing beacon: Supabase schema
-- Paste this whole file into Supabase > SQL Editor > New query, then Run.
-- Safe to run again: it only creates what is missing.
-- ---------------------------------------------------------------------------

-- 1. Outings --------------------------------------------------------------
create table if not exists public.sessions (
  id                 uuid primary key default gen_random_uuid(),
  boat_name          text not null check (char_length(boat_name) between 1 and 80),
  cox_name           text not null check (char_length(cox_name) between 1 and 80),
  crew_count         smallint not null check (crew_count between 1 and 12),
  planned_minutes    smallint not null check (planned_minutes between 10 and 600),
  launched_at        timestamptz not null default now(),
  expected_return_at timestamptz not null,
  -- on_water  : tracking
  -- ashore    : signed off by the crew or by shore cover
  -- auto_ended: GPS stopped by the 3-hour cutoff, NOT yet confirmed ashore
  status             text not null default 'on_water'
                     check (status in ('on_water', 'ashore', 'auto_ended')),
  ended_at           timestamptz,
  ended_by           text check (ended_by in ('rower', 'shore', 'auto')),
  -- latest position, maintained by the trigger below
  last_lat           double precision,
  last_lng           double precision,
  last_speed_knots   real,
  last_heading       real,
  last_battery_pct   smallint,
  last_ping_at       timestamptz,
  created_at         timestamptz not null default now()
);

-- Checklists (added later: these lines upgrade a database made with an earlier version of this file)
alter table public.sessions add column if not exists launch_checks    text[];       -- pre-launch items ticked
alter table public.sessions add column if not exists ashore_checks    text[];       -- end-of-session items ticked
alter table public.sessions add column if not exists problems         text[];       -- problems reported on landing
alter table public.sessions add column if not exists ashore_checks_at timestamptz;

-- 2. GPS heartbeats -------------------------------------------------------
create table if not exists public.gps_pings (
  id           uuid primary key default gen_random_uuid(),  -- set by the phone so retries never duplicate
  session_id   uuid not null references public.sessions (id) on delete cascade,
  lat          double precision not null check (lat between -90 and 90),
  lng          double precision not null check (lng between -180 and 180),
  speed_knots  real,
  heading      real,
  battery_pct  smallint check (battery_pct between 0 and 100),
  recorded_at  timestamptz not null,               -- when the phone took the reading
  received_at  timestamptz not null default now()  -- when it reached the server (shows dead-zone buffering)
);

-- 3. Indexes --------------------------------------------------------------
create index if not exists gps_pings_session_time_idx on public.gps_pings (session_id, recorded_at);
create index if not exists sessions_active_idx on public.sessions (launched_at) where status <> 'ashore';
create index if not exists sessions_ended_idx on public.sessions (ended_at desc) where status = 'ashore';

-- 4. Keep each session's latest position up to date -------------------------
-- Pings uploaded late from the offline queue never overwrite a newer position.
create or replace function public.apply_latest_ping()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.sessions s
     set last_lat         = new.lat,
         last_lng         = new.lng,
         last_speed_knots = new.speed_knots,
         last_heading     = new.heading,
         last_battery_pct = coalesce(new.battery_pct, s.last_battery_pct),
         last_ping_at     = new.recorded_at
   where s.id = new.session_id
     and (s.last_ping_at is null or new.recorded_at >= s.last_ping_at);
  return new;
end;
$$;

drop trigger if exists gps_pings_apply_latest on public.gps_pings;
create trigger gps_pings_apply_latest
  after insert on public.gps_pings
  for each row execute function public.apply_latest_ping();

-- 5. Access for the zero-login app ----------------------------------------
-- The app uses the public "anon"/publishable key, so anyone holding the web address
-- can read positions and log or sign off boats. Nobody can delete anything.
-- See SETUP.md, "Before real use", for what this means and how to tighten it.
grant usage on schema public to anon, authenticated;
grant select, insert, update on public.sessions to anon, authenticated;
grant select, insert on public.gps_pings to anon, authenticated;

alter table public.sessions  enable row level security;
alter table public.gps_pings enable row level security;

drop policy if exists "club can read sessions" on public.sessions;
create policy "club can read sessions" on public.sessions
  for select to anon, authenticated using (true);

drop policy if exists "club can launch" on public.sessions;
create policy "club can launch" on public.sessions
  for insert to anon, authenticated with check (status = 'on_water');

drop policy if exists "club can sign off" on public.sessions;
create policy "club can sign off" on public.sessions
  for update to anon, authenticated using (true) with check (true);

drop policy if exists "club can read pings" on public.gps_pings;
create policy "club can read pings" on public.gps_pings
  for select to anon, authenticated using (true);

drop policy if exists "club can send pings" on public.gps_pings;
create policy "club can send pings" on public.gps_pings
  for insert to anon, authenticated with check (true);

-- 6. Realtime (live pins on the shore dashboard) -----------------------------
do $$
begin
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'sessions') then
    alter publication supabase_realtime add table public.sessions;
  end if;
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'gps_pings') then
    alter publication supabase_realtime add table public.gps_pings;
  end if;
end $$;

-- 7. Optional: delete old location data automatically ------------------------
-- Location history is personal data. To keep 30 days only, enable the pg_cron
-- extension (Database > Extensions), then run:
--
-- select cron.schedule('byc-delete-old-pings', '15 3 * * *',
--   $$ delete from public.gps_pings where recorded_at < now() - interval '30 days' $$);
