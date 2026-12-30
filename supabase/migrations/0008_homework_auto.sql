-- Homework a teacher sets to post later, or every week. Run after 0007. Safe to run again.
create table if not exists homework_rules (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references profiles on delete cascade,
  cls text not null,
  subject text not null check (subject in ('math', 'sci', 'eng', 'sst', 'comp', 'pun')),
  title text not null,
  weekly boolean not null default false,
  next_on date not null, -- the next day it is posted
  at_time time not null,
  due_days smallint not null check (due_days between 0 and 60) -- due this many days after posting
);

alter table homework_rules enable row level security;
