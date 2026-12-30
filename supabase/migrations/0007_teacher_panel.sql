-- Teacher timetable, salary slips and staff details. Run after 0006. Safe to run again.
alter table profiles add column if not exists emp_id text not null default '';
alter table profiles add column if not exists joined_on date;

create table if not exists teacher_timetable (
  teacher_id uuid not null references profiles on delete cascade,
  day smallint not null check (day between 1 and 6), -- 1 Monday to 6 Saturday
  starts time not null,
  ends time not null check (ends > starts),
  subject text not null check (subject in ('math', 'sci', 'eng', 'sst', 'comp', 'pun', 'brk')),
  cls text not null default '',
  room text not null default '',
  primary key (teacher_id, day, starts)
);

-- One row for each month. The amounts are whole rupees: [["Basic pay", 36000], ["HRA", 12000]]
create table if not exists salary_slips (
  teacher_id uuid not null references profiles on delete cascade,
  month date not null check (extract(day from month) = 1),
  earnings jsonb not null default '[]' check (jsonb_typeof(earnings) = 'array'),
  deductions jsonb not null default '[]' check (jsonb_typeof(deductions) = 'array'),
  paid_on date, -- empty until the money is sent
  primary key (teacher_id, month)
);

alter table teacher_timetable enable row level security;
alter table salary_slips enable row level security;
