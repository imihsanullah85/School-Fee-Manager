-- Monthly fee records
create table if not exists public.fee_payments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  month text not null check (month ~ '^[0-9]{4}-[0-9]{2}$'),
  paid boolean not null default false,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  amount_paid numeric(12,2) not null default 0
    constraint fee_payments_amount_paid_nonnegative check (amount_paid >= 0),
  unique (school_id, student_id, month)
);

create index if not exists index_fee_payments_lookup
on public.fee_payments(school_id, month, student_id);

alter table public.fee_payments enable row level security;

drop policy if exists "Staff can read own school fee payments" on public.fee_payments;
drop policy if exists "Staff can insert own school fee payments" on public.fee_payments;
drop policy if exists "Staff can update own school fee payments" on public.fee_payments;
drop policy if exists "Staff can delete own school fee payments" on public.fee_payments;

create policy "Staff can read own school fee payments"
on public.fee_payments for select
using (school_id = public.current_staff_school_id());

create policy "Staff can insert own school fee payments"
on public.fee_payments for insert
with check (
  school_id = public.current_staff_school_id()
  and exists (
    select 1 from public.students s
    where s.id = student_id
      and s.school_id = public.current_staff_school_id()
  )
);

create policy "Staff can update own school fee payments"
on public.fee_payments for update
using (school_id = public.current_staff_school_id())
with check (
  school_id = public.current_staff_school_id()
  and exists (
    select 1 from public.students s
    where s.id = student_id
      and s.school_id = public.current_staff_school_id()
  )
);

create policy "Staff can delete own school fee payments"
on public.fee_payments for delete
using (school_id = public.current_staff_school_id());

alter table public.fee_payments
add column if not exists amount_paid numeric(12,2) not null default 0;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'fee_payments_amount_paid_nonnegative'
      and conrelid = 'public.fee_payments'::regclass
  ) then
    alter table public.fee_payments
    add constraint fee_payments_amount_paid_nonnegative
    check (amount_paid >= 0);
  end if;
end $$;
