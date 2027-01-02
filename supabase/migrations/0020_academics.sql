-- Classes 1 to 12 with sections, subject teachers, class timetables and the school profile.
-- Run after 0019. Safe to run again.

-- Every class starts with section A. A class that already has a section is left alone.
insert into classes (name)
  select 'Class ' || n || ' A' from generate_series(1, 12) n
  where not exists (select 1 from classes c where c.name ~ ('^Class ' || n || '( |$)'))
on conflict do nothing;

-- More subjects of the Indian school years.
do $$
declare t text;
begin
  foreach t in array array['class_subjects', 'homework', 'quizzes', 'class_teaching', 'teacher_timetable', 'homework_rules'] loop
    execute format('alter table %I drop constraint if exists %I', t, t || '_subject_check');
    execute format('alter table %I add constraint %I check (subject in (''math'',''sci'',''eng'',''sst'',''comp'',''pun'',''hin'',''evs'',''san'',''phy'',''chem'',''bio'',''acc'',''bst'',''eco'',''art'',''pe'',''brk''))', t, t || '_subject_check');
  end loop;
end $$;

create table if not exists class_timetable (
  cls text not null check (cls <> ''),
  day smallint not null check (day between 1 and 6), -- 1 Monday to 6 Saturday
  starts time not null,
  ends time not null check (ends > starts),
  subject text not null check (subject in ('math','sci','eng','sst','comp','pun','hin','evs','san','phy','chem','bio','acc','bst','eco','art','pe','brk')),
  teacher_id uuid references profiles on delete set null,
  room text not null default '',
  primary key (cls, day, starts)
);
create index if not exists class_timetable_teacher on class_timetable (teacher_id, day);
alter table class_timetable enable row level security;

alter table school_settings add column if not exists address text not null default '';
alter table school_settings add column if not exists phone text not null default '';
alter table school_settings add column if not exists email text not null default '';
alter table school_settings add column if not exists website text not null default '';
alter table school_settings add column if not exists principal text not null default '';
alter table school_settings add column if not exists board text not null default 'CBSE';
alter table school_settings add column if not exists affiliation_no text not null default '';
alter table school_settings add column if not exists udise text not null default '';
alter table school_settings add column if not exists session text not null default '2026-27';
alter table school_settings add column if not exists day_start time not null default '08:00';
alter table school_settings add column if not exists period_mins smallint not null default 40 check (period_mins between 20 and 90);
alter table school_settings add column if not exists periods smallint not null default 8 check (periods between 1 and 12);
alter table school_settings add column if not exists lunch_after smallint not null default 4 check (lunch_after between 0 and 12);
alter table school_settings add column if not exists lunch_mins smallint not null default 30 check (lunch_mins between 0 and 90);
