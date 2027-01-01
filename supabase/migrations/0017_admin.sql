-- Admin panel: accounts made by the office, classes and bus routes. Run after 0016. Safe to run again.

-- A removed person keeps their records but can no longer sign in.
alter type user_role add value if not exists 'left';

alter table profiles add column if not exists dob date;
alter table profiles add column if not exists email text not null default '';        -- where login details are mailed
alter table profiles add column if not exists must_change boolean not null default false; -- still on the first password
alter table profiles add column if not exists left_role text not null default '';    -- what they were before removal
alter table profiles add column if not exists emp_id text not null default '';
alter table profiles add column if not exists login_sent_at timestamptz;

create table if not exists classes (
  name text primary key check (name <> '' and char_length(name) <= 30)
);
insert into classes (name)
  select cls from profiles where cls <> '' and char_length(cls) <= 30
  union select cls from class_incharge where char_length(cls) <= 30
on conflict do nothing;

create table if not exists bus_routes (
  id uuid primary key default gen_random_uuid(),
  name text not null check (name <> ''),
  bus_no text not null default '',
  driver text not null default '',
  driver_phone text not null default '',
  pickup text not null default '',  -- first pickup time, as the office writes it
  stops text not null default ''
);
create unique index if not exists bus_route_name on bus_routes (lower(name));
insert into bus_routes (name) select distinct route from profiles where route <> '' on conflict do nothing;

alter table classes enable row level security;
alter table bus_routes enable row level security;
