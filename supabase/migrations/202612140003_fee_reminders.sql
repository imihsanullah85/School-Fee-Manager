-- WhatsApp reminder attempts for monthly fee follow-up
create table if not exists public.fee_reminders (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  month text not null check (month ~ '^[0-9]{4}-[0-9]{2}$'),
  channel text not null default 'whatsapp' check (channel = 'whatsapp'),
  status text not null default 'opened' check (status in ('opened', 'sent')),
  opened_at timestamptz not null default now(),
  sent_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists index_fee_reminders_lookup
on public.fee_reminders(school_id, student_id, month, created_at desc);

alter table public.fee_reminders enable row level security;

drop policy if exists "Staff can read own school fee reminders" on public.fee_reminders;
drop policy if exists "Staff can insert own school fee reminders" on public.fee_reminders;
drop policy if exists "Staff can update own school fee reminders" on public.fee_reminders;

create policy "Staff can read own school fee reminders"
on public.fee_reminders for select
using (school_id = public.current_staff_school_id());

create policy "Staff can insert own school fee reminders"
on public.fee_reminders for insert
with check (
  school_id = public.current_staff_school_id()
  and created_by = auth.uid()
  and exists (
    select 1 from public.students s
    where s.id = student_id
      and s.school_id = public.current_staff_school_id()
  )
);

create policy "Staff can update own school fee reminders"
on public.fee_reminders for update
using (school_id = public.current_staff_school_id())
with check (school_id = public.current_staff_school_id());
