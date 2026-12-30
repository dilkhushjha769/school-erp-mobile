-- Trips a student will not take. Run after 0010. Safe to run again.
create table if not exists bus_skips (
  student_id uuid not null references profiles on delete cascade,
  on_date date not null,
  trip text not null check (trip in ('morning', 'afternoon')),
  created_at timestamptz not null default now(),
  primary key (student_id, on_date, trip)
);
alter table bus_skips enable row level security;
