-- Teacher leave and substitute lectures; exam datesheet, seating and invigilators. Run after 0020_academics. Safe to run again.
alter table notices drop constraint if exists notices_type_check;
alter table notices add constraint notices_type_check check (type in ('fee', 'work', 'doc', 'event', 'leave', 'help', 'library', 'cover', 'exam'));

create table if not exists teacher_leaves (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references profiles on delete cascade,
  from_date date not null,
  to_date date not null check (to_date >= from_date),
  reason text not null default 'Other' check (reason in ('Sick', 'Family', 'Duty', 'Other')),
  created_at timestamptz not null default now()
);
create index if not exists teacher_leaves_dates on teacher_leaves (to_date, from_date);

-- One lecture handed to another teacher on one date.
create table if not exists substitutions (
  on_date date not null,
  starts time not null,
  ends time not null check (ends > starts),
  absent_id uuid not null references profiles on delete cascade,
  substitute_id uuid not null references profiles on delete cascade,
  cls text not null,
  subject text not null,
  room text not null default '',
  primary key (on_date, absent_id, starts),
  unique (on_date, substitute_id, starts)
);

-- The datesheet: one paper for a class on a day.
create table if not exists exam_papers (
  on_date date not null,
  cls text not null check (cls <> ''),
  subject text not null check (char_length(subject) between 1 and 40),
  starts time not null default '09:00',
  primary key (on_date, cls)
);
-- The seating of one exam day. Students and teachers see it once released (the day before).
create table if not exists exam_days (
  on_date date primary key,
  approved boolean not null default false,
  released_at timestamptz,
  unplaced integer not null default 0
);
create table if not exists exam_seats (
  on_date date not null references exam_days on delete cascade,
  student_id uuid not null references profiles on delete cascade,
  room text not null,
  bench integer not null,                         -- 0 is front left, counted row by row
  side integer not null,                          -- place on the bench
  per_bench integer not null,
  benches integer not null,
  primary key (on_date, student_id),
  unique (on_date, room, bench, side)
);
create table if not exists exam_duties (
  on_date date not null references exam_days on delete cascade,
  room text not null,
  teacher_id uuid not null references profiles on delete cascade,
  primary key (on_date, room),
  unique (on_date, teacher_id)
);

alter table teacher_leaves enable row level security;
alter table substitutions enable row level security;
alter table exam_papers enable row level security;
alter table exam_days enable row level security;
alter table exam_seats enable row level security;
alter table exam_duties enable row level security;
