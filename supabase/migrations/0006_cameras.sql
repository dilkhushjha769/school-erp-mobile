-- Admin-managed class cameras. Run after 0005.

create table if not exists cameras (
  id uuid primary key default gen_random_uuid(),
  name text not null check (name <> ''),
  rtsp_url text not null check (rtsp_url <> ''),
  cls text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists cameras_cls on cameras (cls);

alter table cameras enable row level security;
