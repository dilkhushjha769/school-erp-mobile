-- Face matching: a camera reading also remembers who to double-check and who has no photo. Run after 0013.
alter table camera_jobs add column if not exists unsure jsonb not null default '[]';
alter table camera_jobs add column if not exists no_photo jsonb not null default '[]';
