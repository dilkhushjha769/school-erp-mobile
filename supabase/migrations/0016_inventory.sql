-- School inventory: rooms, items, stock per room, work to be done. Run after 0015. Safe to run again.
create table if not exists inv_rooms (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(name) between 1 and 40),
  kind text not null default 'class' check (kind in ('class', 'lab', 'office', 'common'))
);
-- `seats` > 0: a classroom needs one for every `seats` students. Otherwise it needs `per_class`.
create table if not exists inv_items (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 30),
  icon text not null default 'cube',
  seats integer not null default 0 check (seats between 0 and 20),
  per_class integer not null default 0 check (per_class between 0 and 500),
  service_days integer not null default 0 check (service_days between 0 and 1825),
  archived boolean not null default false
);
create unique index if not exists inv_item_name on inv_items (lower(name)) where not archived;
create table if not exists inv_stock (
  room_id uuid not null references inv_rooms on delete cascade,
  item_id uuid not null references inv_items on delete cascade,
  total integer not null default 0 check (total between 0 and 10000),
  damaged integer not null default 0 check (damaged >= 0 and damaged <= total),
  serviced_on date,
  primary key (room_id, item_id)
);
create table if not exists inv_tasks (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references inv_rooms on delete cascade,
  item_id uuid references inv_items on delete set null,
  kind text not null check (kind in ('repair', 'buy', 'service', 'other')),
  title text not null check (char_length(title) between 1 and 80),
  qty integer not null default 1 check (qty between 1 and 1000),
  priority text not null default 'Normal' check (priority in ('Low', 'Normal', 'Urgent')),
  status text not null default 'Open' check (status in ('Open', 'Working', 'Done')),
  cost integer not null default 0 check (cost between 0 and 100000000),
  created_by uuid references profiles on delete set null,
  created_at timestamptz not null default now(),
  done_at timestamptz
);
create table if not exists inv_log (
  id bigint generated always as identity primary key,
  who text not null,
  what text not null,
  created_at timestamptz not null default now()
);
create index if not exists inv_tasks_open on inv_tasks (created_at desc);

insert into inv_items (name, icon, seats, per_class, service_days)
select * from (values
  ('Bench', 'reorder-two', 2, 0, 0), ('Fan', 'aperture', 0, 4, 0), ('Tube light', 'bulb', 0, 4, 0),
  ('Blackboard', 'easel', 0, 1, 0), ('Teacher table', 'tablet-landscape', 0, 1, 0), ('Chair', 'person', 0, 1, 0),
  ('Computer', 'desktop', 0, 0, 180), ('Projector', 'videocam', 0, 0, 180), ('Water cooler', 'water', 0, 0, 90),
  ('CCTV camera', 'camera', 0, 1, 0), ('Dustbin', 'trash', 0, 1, 0), ('Fire extinguisher', 'flame', 0, 0, 365)
) v(name, icon, seats, per_class, service_days)
where not exists (select 1 from inv_items);
insert into inv_rooms (name) select distinct cls from profiles where role = 'student' and cls <> '' on conflict do nothing;

alter table inv_rooms enable row level security;
alter table inv_items enable row level security;
alter table inv_stock enable row level security;
alter table inv_tasks enable row level security;
alter table inv_log enable row level security;
