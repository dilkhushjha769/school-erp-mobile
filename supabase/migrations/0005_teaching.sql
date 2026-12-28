-- Classes a teacher teaches. Attendance stays limited to class_incharge. Run after 0004.
create table if not exists class_teaching (
  teacher_id uuid not null references profiles on delete cascade,
  cls text not null check (cls <> ''),
  subject text not null check (subject in ('math', 'sci', 'eng', 'sst', 'comp', 'pun')),
  primary key (teacher_id, cls, subject)
);
alter table class_teaching enable row level security;
