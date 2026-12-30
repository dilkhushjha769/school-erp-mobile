-- A file (PDF or photo) a teacher attaches to homework. Run after 0011. Safe to run again.
alter table homework add column if not exists file_path text;
alter table homework add column if not exists file_name text;
alter table homework_rules add column if not exists file_path text;
alter table homework_rules add column if not exists file_name text;
