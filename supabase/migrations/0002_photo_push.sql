-- Profile photos and push notification tokens. Run after 0001.
alter table profiles add column if not exists photo_path text;

create table if not exists push_tokens (
  token text primary key,
  user_id uuid not null references profiles on delete cascade,
  updated_at timestamptz not null default now()
);
create index if not exists push_tokens_user on push_tokens (user_id);
alter table push_tokens enable row level security;
