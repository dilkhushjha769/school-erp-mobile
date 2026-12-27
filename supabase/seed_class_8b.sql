-- Optional sample content for 'Class 8 B', to try the screens. Edit before real use.
insert into class_subjects (cls, subject, teacher, room, topic, done, total) values
  ('Class 8 B', 'math', 'Mrs. Kaur', 'Room 12', 'Linear equations', 9, 14),
  ('Class 8 B', 'sci', 'Mr. Verma', 'Lab 1', 'Force and pressure', 11, 16),
  ('Class 8 B', 'eng', 'Ms. Dsouza', 'Room 12', 'Reported speech', 8, 12),
  ('Class 8 B', 'sst', 'Mr. Singh', 'Room 12', 'The judiciary', 10, 18),
  ('Class 8 B', 'comp', 'Ms. Gill', 'Lab 2', 'HTML tables', 6, 9),
  ('Class 8 B', 'pun', 'Mrs. Sandhu', 'Room 12', 'Grammar', 7, 11)
on conflict do nothing;
insert into homework (id, cls, subject, title, due_on) values
  ('a1', 'Class 8 B', 'math', 'Exercise 2.4', current_date),
  ('a2', 'Class 8 B', 'sci', 'Friction lab report', current_date + 3),
  ('a3', 'Class 8 B', 'eng', 'Letter to the editor', current_date + 4)
on conflict do nothing;
insert into quizzes (cls, subject, title, held_on, max_score)
select * from (values
  ('Class 8 B', 'math', 'Equations quiz', current_date + 5, 20),
  ('Class 8 B', 'sci', 'Force quiz', current_date - 6, 20)
) v where not exists (select 1 from quizzes where cls = 'Class 8 B');
