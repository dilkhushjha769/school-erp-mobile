-- Automatic attendance takes several pictures between two times. Run after 0014.
alter table camera_schedule add column if not exists until_time time not null default '11:00';
alter table camera_schedule add column if not exists shots integer not null default 10 check (shots between 1 and 20);
update camera_schedule set until_time = least(at_time + interval '2 hours', time '23:59') where until_time <= at_time;
