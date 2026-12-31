-- Report card photos, one per student and exam. Run after 0012. Safe to run again.
create table if not exists report_cards (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references profiles on delete cascade,
  term text not null check (char_length(term) between 1 and 40),
  path text not null,
  name text not null,
  uploaded_by uuid references profiles on delete set null,
  created_at timestamptz not null default now(),
  unique (student_id, term)
);
alter table report_cards enable row level security;
