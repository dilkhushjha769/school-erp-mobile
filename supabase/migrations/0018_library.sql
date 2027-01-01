-- Library: books, copies, loans, reservations, fines, suggestions, e-library. Run after 0017. Safe to run again.
create table if not exists lib_settings (
  one boolean primary key default true check (one),
  loan_days integer not null default 14 check (loan_days between 1 and 365),
  max_student integer not null default 2 check (max_student between 0 and 50),
  max_staff integer not null default 5 check (max_staff between 0 and 50),
  fine_per_day integer not null default 2 check (fine_per_day between 0 and 1000),
  grace_days integer not null default 0 check (grace_days between 0 and 30),
  max_fine integer not null default 200 check (max_fine between 0 and 100000),
  fine_limit integer not null default 100 check (fine_limit between 0 and 100000),
  max_renewals integer not null default 1 check (max_renewals between 0 and 20),
  hold_days integer not null default 3 check (hold_days between 1 and 30),
  lost_extra integer not null default 50 check (lost_extra between 0 and 100000),
  hours text not null default 'Monday to Saturday, 8:00 to 15:00' check (char_length(hours) <= 100),
  rules text not null default 'Keep books clean. Return them on time. Keep silence in the reading room.' check (char_length(rules) <= 1000)
);
insert into lib_settings default values on conflict do nothing;

create table if not exists lib_books (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 150),
  author text not null default '' check (char_length(author) <= 100),
  isbn text not null default '' check (char_length(isbn) <= 20),
  category text not null default 'General' check (char_length(category) between 1 and 40),
  publisher text not null default '' check (char_length(publisher) <= 100),
  shelf text not null default '' check (char_length(shelf) <= 30),
  price integer not null default 0 check (price between 0 and 100000),
  archived boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index if not exists lib_book_isbn on lib_books (isbn) where isbn <> '' and not archived;
create index if not exists lib_book_title on lib_books (lower(title)) where not archived;

-- One row for each physical book. `code` is the accession number written or stuck on it.
create sequence if not exists lib_code;
create table if not exists lib_copies (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references lib_books on delete cascade,
  code text not null unique default 'L' || lpad(nextval('lib_code')::text, 5, '0'),
  status text not null default 'available' check (status in ('available', 'issued', 'lost', 'damaged', 'withdrawn'))
);
create index if not exists lib_copy_book on lib_copies (book_id);

create table if not exists lib_loans (
  id uuid primary key default gen_random_uuid(),
  copy_id uuid not null references lib_copies on delete cascade,
  member_id uuid not null references profiles on delete cascade,
  issued_on date not null,
  due_on date not null,
  returned_on date,
  renewals integer not null default 0,
  fine integer not null default 0 check (fine >= 0),
  fine_status text not null default 'none' check (fine_status in ('none', 'due', 'paid', 'waived')),
  note text not null default '' check (char_length(note) <= 120),
  reminded_on date,
  issued_by uuid references profiles on delete set null,
  returned_by uuid references profiles on delete set null,
  created_at timestamptz not null default now()
);
-- The database itself refuses to lend one copy twice.
create unique index if not exists lib_loan_open on lib_loans (copy_id) where returned_on is null;
create index if not exists lib_loan_member on lib_loans (member_id, created_at desc);
create index if not exists lib_loan_due on lib_loans (due_on) where returned_on is null;

create table if not exists lib_holds (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references lib_books on delete cascade,
  member_id uuid not null references profiles on delete cascade,
  status text not null default 'waiting' check (status in ('waiting', 'ready', 'done', 'cancelled', 'expired')),
  ready_until date,
  created_at timestamptz not null default now()
);
create unique index if not exists lib_hold_once on lib_holds (book_id, member_id) where status in ('waiting', 'ready');

create table if not exists lib_blocks (
  member_id uuid primary key references profiles on delete cascade,
  reason text not null check (char_length(reason) between 1 and 120)
);
create table if not exists lib_suggestions (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references profiles on delete cascade,
  title text not null check (char_length(title) between 1 and 150),
  author text not null default '' check (char_length(author) <= 100),
  status text not null default 'new' check (status in ('new', 'approved', 'bought', 'rejected')),
  created_at timestamptz not null default now()
);
create table if not exists lib_resources (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 100),
  url text not null check (url like 'https://%' and char_length(url) <= 500),
  cls text not null default '',
  created_at timestamptz not null default now()
);
create table if not exists lib_log (
  id bigint generated always as identity primary key,
  who text not null,
  what text not null,
  created_at timestamptz not null default now()
);

alter table notices drop constraint if exists notices_type_check;
alter table notices add constraint notices_type_check check (type in ('fee', 'work', 'doc', 'event', 'leave', 'help', 'library'));

-- Same as every other table: no policies, so only the Rust API can read or write.
alter table lib_settings enable row level security;
alter table lib_books enable row level security;
alter table lib_copies enable row level security;
alter table lib_loans enable row level security;
alter table lib_holds enable row level security;
alter table lib_blocks enable row level security;
alter table lib_suggestions enable row level security;
alter table lib_resources enable row level security;
alter table lib_log enable row level security;
