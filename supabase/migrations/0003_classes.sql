-- Subjects, homework and quizzes for each class. Run after 0002.
create table if not exists class_subjects (
  cls text not null,
  subject text not null check (subject in ('math', 'sci', 'eng', 'sst', 'comp', 'pun')),
  teacher text not null,
  room text not null default '',
  topic text not null default '',
  done integer not null default 0,
  total integer not null default 1 check (total > 0 and done between 0 and total),
  primary key (cls, subject)
);
create table if not exists homework (
  id text primary key default gen_random_uuid()::text,
  cls text not null,
  subject text not null check (subject in ('math', 'sci', 'eng', 'sst', 'comp', 'pun')),
  title text not null,
  due_on date not null
);
create table if not exists quizzes (
  id uuid primary key default gen_random_uuid(),
  cls text not null,
  subject text not null check (subject in ('math', 'sci', 'eng', 'sst', 'comp', 'pun')),
  title text not null,
  held_on date not null,
  max_score integer not null check (max_score > 0)
);
create table if not exists quiz_scores (
  quiz_id uuid not null references quizzes on delete cascade,
  student_id uuid not null references profiles on delete cascade,
  score integer not null check (score >= 0),
  primary key (quiz_id, student_id)
);
create index if not exists homework_cls on homework (cls, due_on);
create index if not exists quizzes_cls on quizzes (cls, held_on);
alter table class_subjects enable row level security;
alter table homework enable row level security;
alter table quizzes enable row level security;
alter table quiz_scores enable row level security;
