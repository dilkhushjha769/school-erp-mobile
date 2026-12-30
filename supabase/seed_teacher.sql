-- Sample timetable, salary and staff details for one teacher.
-- Replace TEACHER-UUID, then run after 0007.
update profiles set emp_id = 'TCH-204', joined_on = '2022-04-10' where id = 'TEACHER-UUID';

insert into teacher_timetable (teacher_id, day, starts, ends, subject, cls, room)
select 'TEACHER-UUID', d, p.starts::time, p.ends::time, p.subject, p.cls, p.room
from generate_series(1, 6) d
cross join (values
  ('08:30', '09:15', 'math', 'Class 8 B', 'Room 12'),
  ('09:15', '10:00', 'math', 'Class 7 A', 'Room 08'),
  ('10:00', '10:45', 'brk', '', 'Staff room'),
  ('10:45', '11:30', 'sci', 'Class 7 A', 'Lab 2')
) p (starts, ends, subject, cls, room)
on conflict do nothing;

insert into salary_slips (teacher_id, month, earnings, deductions, paid_on) values
  ('TEACHER-UUID', '2026-11-01', '[["Basic pay",36000],["HRA",12000],["Allowances",8400]]', '[["PF",2800],["Professional tax",1200]]', '2026-11-28'),
  ('TEACHER-UUID', '2026-12-01', '[["Basic pay",36000],["HRA",12000],["Allowances",8400]]', '[["PF",2800],["Professional tax",1200]]', '2026-12-28')
on conflict do nothing;
