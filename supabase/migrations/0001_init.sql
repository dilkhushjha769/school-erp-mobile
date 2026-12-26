-- Run once in the Supabase SQL editor (or `supabase db push`).
create type user_role as enum ('student', 'teacher', 'admin');

create table profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role user_role not null default 'student',
  name text not null,
  cls text not null default '',
  roll text not null default '',
  adm text not null default '',
  parent text not null default '',
  phone text not null default '',
  blood text not null default '',
  route text not null default ''
);
create table fees (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references profiles on delete cascade,
  title text not null,
  amount integer not null check (amount > 0),
  due_on date not null,
  status text not null default 'Due' check (status in ('Due', 'Checking', 'Paid')),
  receipt_path text,
  receipt_name text
);
create table documents (
  student_id uuid not null references profiles on delete cascade,
  kind text not null check (kind in ('id', 'birth', 'photo', 'medical', 'address')),
  path text not null,
  name text not null,
  created_at timestamptz not null default now(),
  primary key (student_id, kind)
);
create table leaves (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references profiles on delete cascade,
  reason text not null check (reason in ('Sick', 'Family', 'Function', 'Other')),
  from_date date not null,
  to_date date not null check (to_date >= from_date),
  file_path text,
  file_name text,
  status text not null default 'Waiting' check (status in ('Waiting', 'Approved', 'Rejected')),
  created_at timestamptz not null default now()
);
create table tickets (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references profiles on delete cascade,
  kind text not null check (kind in ('Complaint', 'Feedback')),
  topic text not null check (topic in ('Class', 'Bus', 'Fees', 'Other')),
  mood text check (mood in ('Sad', 'Okay', 'Happy')),
  body text not null default '' check (char_length(body) <= 300),
  file_path text,
  file_name text,
  status text not null default 'Sent' check (status in ('Sent', 'Solved')),
  created_at timestamptz not null default now()
);
create table submissions (
  student_id uuid not null references profiles on delete cascade,
  assignment_key text not null,
  path text not null,
  name text not null,
  grade text,
  created_at timestamptz not null default now(),
  primary key (student_id, assignment_key)
);
create table notices (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references profiles on delete cascade,
  type text not null check (type in ('fee', 'work', 'doc', 'event', 'leave', 'help')),
  title text not null,
  href text not null,
  action text not null default 'View',
  read boolean not null default false,
  created_at timestamptz not null default now()
);

create index on profiles (cls);
create index on fees (student_id, due_on);
create index on leaves (student_id, created_at desc);
create index on tickets (student_id, created_at desc);
create index on notices (student_id, created_at desc);

-- Row level security with no policies: the app's public key can read nothing.
-- Only the Rust API (direct database connection) touches these tables.
alter table profiles enable row level security;
alter table fees enable row level security;
alter table documents enable row level security;
alter table leaves enable row level security;
alter table tickets enable row level security;
alter table submissions enable row level security;
alter table notices enable row level security;

-- Private file bucket. Files are read only through short-lived signed links.
insert into storage.buckets (id, name, public) values ('school-files', 'school-files', false)
on conflict (id) do nothing;
