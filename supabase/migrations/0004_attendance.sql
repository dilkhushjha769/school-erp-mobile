-- Teacher panel: class in-charge, attendance and camera requests. Run after 0003.

-- A teacher marks attendance only for the classes listed here.
create table if not exists class_incharge (
  teacher_id uuid not null references profiles on delete cascade,
  cls text not null check (cls <> ''),
  primary key (teacher_id, cls)
);
-- Existing teachers keep the class already on their profile.
insert into class_incharge (teacher_id, cls)
  select id, cls from profiles where role = 'teacher' and cls <> ''
on conflict do nothing;

create table if not exists attendance (
  student_id uuid not null references profiles on delete cascade,
  on_date date not null,
  status text not null check (status in ('P', 'L', 'A')),
  cls text not null,
  method text not null check (method in ('manual', 'register', 'camera')),
  marked_by uuid references profiles on delete set null,
  updated_at timestamptz not null default now(),
  primary key (student_id, on_date)
);
create index if not exists attendance_cls on attendance (cls, on_date);

-- The app asks for a camera reading; the program on the school computer picks it up.
create table if not exists camera_jobs (
  id uuid primary key default gen_random_uuid(),
  cls text not null,
  requested_by uuid references profiles on delete set null,
  status text not null default 'waiting' check (status in ('waiting', 'working', 'done', 'failed')),
  present jsonb not null default '[]',
  faces integer not null default 0,
  note text not null default '',
  scheduled boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists camera_jobs_waiting on camera_jobs (cls, created_at) where status = 'waiting';

-- A fixed time at which the camera takes a class by itself, Monday to Saturday.
create table if not exists camera_schedule (
  cls text primary key,
  at_time time not null,
  done_on date,
  tried_at timestamptz
);

alter table camera_schedule enable row level security;
alter table class_incharge enable row level security;
alter table attendance enable row level security;
alter table camera_jobs enable row level security;
