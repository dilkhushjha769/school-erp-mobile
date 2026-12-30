-- School finance. Run after 0008. Safe to run again.
-- Every rupee in or out is one row in `payments`. Amounts are whole rupees.
create table if not exists school_settings (
  id boolean primary key default true check (id),
  upi_id text not null default '',
  name text not null default 'School'
);
insert into school_settings default values on conflict do nothing;

create table if not exists staff_pay (
  teacher_id uuid primary key references profiles on delete cascade,
  salary integer not null default 0 check (salary >= 0),
  upi_id text not null default ''
);

create table if not exists expense_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 30),
  icon text not null default 'pricetag',
  color text not null default '#3546D0',
  archived boolean not null default false
);
create unique index if not exists expense_category_name on expense_categories (lower(name)) where not archived;
insert into expense_categories (name, icon, color)
select * from (values ('Electricity', 'flash', '#B86E00'), ('Transport', 'bus', '#3546D0'), ('Supplies', 'pencil', '#0E7C99'), ('Repairs', 'construct', '#C23A78')) v
where not exists (select 1 from expense_categories);

create table if not exists payments (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('fee', 'salary', 'expense')),
  amount integer not null check (amount > 0),
  party text not null default '',
  title text not null default '',
  method text not null default 'Other' check (method in ('Cash', 'UPI', 'Bank', 'Cheque', 'Other')),
  reference text not null default '',
  paid_on date not null default current_date,
  fee_id uuid references fees on delete set null,
  teacher_id uuid references profiles on delete set null,
  month date,
  category_id uuid references expense_categories,
  request_id uuid unique, -- the same tap sent twice is saved once
  created_by uuid references profiles on delete set null,
  created_at timestamptz not null default now(),
  voided_at timestamptz -- undone payments are kept for the record
);
-- A fee or a month of salary can be paid only once.
create unique index if not exists payments_fee on payments (fee_id) where voided_at is null;
create unique index if not exists payments_salary on payments (teacher_id, month) where voided_at is null;
create index if not exists payments_date on payments (paid_on desc) where voided_at is null;

-- Fees and salaries can also be marked paid elsewhere (receipt check, SQL editor). The ledger follows.
create or replace function ledger_fee() returns trigger language plpgsql set search_path = public as $$
begin
  if new.status = 'Paid' then
    insert into payments (kind, amount, party, title, fee_id)
    values ('fee', new.amount, coalesce((select name from profiles where id = new.student_id), ''), new.title, new.id)
    on conflict do nothing;
  elsif tg_op = 'UPDATE' and old.status = 'Paid' then
    update payments set voided_at = now() where fee_id = new.id and voided_at is null;
  end if;
  return new;
end $$;
drop trigger if exists fee_ledger on fees;
create trigger fee_ledger after insert or update of status on fees for each row execute function ledger_fee();

create or replace function ledger_salary() returns trigger language plpgsql set search_path = public as $$
declare net integer;
begin
  select coalesce((select sum((e->>1)::numeric) from jsonb_array_elements(new.earnings) e), 0)
       - coalesce((select sum((d->>1)::numeric) from jsonb_array_elements(new.deductions) d), 0) into net;
  if new.paid_on is not null and net > 0 then
    insert into payments (kind, amount, party, title, teacher_id, month, paid_on)
    values ('salary', net, coalesce((select name from profiles where id = new.teacher_id), ''), 'Salary', new.teacher_id, new.month, new.paid_on)
    on conflict do nothing;
  elsif new.paid_on is null then
    update payments set voided_at = now() where teacher_id = new.teacher_id and month = new.month and voided_at is null;
  end if;
  return new;
end $$;
drop trigger if exists salary_ledger on salary_slips;
create trigger salary_ledger after insert or update of paid_on on salary_slips for each row execute function ledger_salary();

-- Bring in what was already paid. An old fee has no payment date, so its due date is used.
insert into payments (kind, amount, party, title, fee_id, paid_on)
select 'fee', f.amount, p.name, f.title, f.id, least(f.due_on, current_date) from fees f join profiles p on p.id = f.student_id where f.status = 'Paid'
and not exists (select 1 from payments x where x.fee_id = f.id)
on conflict do nothing;
update salary_slips s set paid_on = paid_on where paid_on is not null
and not exists (select 1 from payments x where x.teacher_id = s.teacher_id and x.month = s.month);

alter table school_settings enable row level security;
alter table staff_pay enable row level security;
alter table expense_categories enable row level security;
alter table payments enable row level security;
