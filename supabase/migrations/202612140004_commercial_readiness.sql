-- Commercial readiness: role enforcement and WhatsApp Cloud delivery states.

-- Older installations used the generic `staff` role. Preserve access for those
-- existing users as administrators before enforcing the commercial role set.
update public.staff_members
set role = 'admin'
where role is null or role not in ('admin', 'accountant', 'teacher');

alter table public.staff_members
  alter column role set default 'teacher';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'staff_members_role_check'
      and conrelid = 'public.staff_members'::regclass
  ) then
    alter table public.staff_members
    add constraint staff_members_role_check
    check (role in ('admin', 'accountant', 'teacher'));
  end if;
end $$;

create or replace function public.current_staff_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role
  from public.staff_members
  where user_id = auth.uid()
  limit 1
$$;

drop policy if exists "Staff can insert own school students" on public.students;
drop policy if exists "Staff can update own school students" on public.students;
drop policy if exists "Staff can delete own school students" on public.students;

create policy "Managers can insert own school students"
on public.students for insert
with check (
  school_id = public.current_staff_school_id()
  and public.current_staff_role() in ('admin', 'accountant')
);

create policy "Managers can update own school students"
on public.students for update
using (
  school_id = public.current_staff_school_id()
  and public.current_staff_role() in ('admin', 'accountant')
)
with check (
  school_id = public.current_staff_school_id()
  and public.current_staff_role() in ('admin', 'accountant')
);

create policy "Managers can delete own school students"
on public.students for delete
using (
  school_id = public.current_staff_school_id()
  and public.current_staff_role() in ('admin', 'accountant')
);

drop policy if exists "Staff can insert own school fee payments" on public.fee_payments;
drop policy if exists "Staff can update own school fee payments" on public.fee_payments;
drop policy if exists "Staff can delete own school fee payments" on public.fee_payments;

create policy "Managers can insert own school fee payments"
on public.fee_payments for insert
with check (
  school_id = public.current_staff_school_id()
  and public.current_staff_role() in ('admin', 'accountant')
  and exists (
    select 1 from public.students s
    where s.id = student_id
      and s.school_id = public.current_staff_school_id()
  )
);

create policy "Managers can update own school fee payments"
on public.fee_payments for update
using (
  school_id = public.current_staff_school_id()
  and public.current_staff_role() in ('admin', 'accountant')
)
with check (
  school_id = public.current_staff_school_id()
  and public.current_staff_role() in ('admin', 'accountant')
  and exists (
    select 1 from public.students s
    where s.id = student_id
      and s.school_id = public.current_staff_school_id()
  )
);

create policy "Managers can delete own school fee payments"
on public.fee_payments for delete
using (
  school_id = public.current_staff_school_id()
  and public.current_staff_role() in ('admin', 'accountant')
);

alter table public.fee_reminders
  add column if not exists provider_message_id text,
  add column if not exists provider_error text,
  add column if not exists delivered_at timestamptz,
  add column if not exists read_at timestamptz,
  add column if not exists failed_at timestamptz;

alter table public.fee_reminders
  drop constraint if exists fee_reminders_status_check;

alter table public.fee_reminders
  add constraint fee_reminders_status_check
  check (status in ('opened', 'sent', 'delivered', 'read', 'failed'));

create index if not exists index_fee_reminders_provider_message_id
on public.fee_reminders(provider_message_id)
where provider_message_id is not null;

drop policy if exists "Staff can insert own school fee reminders" on public.fee_reminders;
drop policy if exists "Staff can update own school fee reminders" on public.fee_reminders;

create policy "Managers can insert own school fee reminders"
on public.fee_reminders for insert
with check (
  school_id = public.current_staff_school_id()
  and public.current_staff_role() in ('admin', 'accountant')
  and created_by = auth.uid()
  and exists (
    select 1 from public.students s
    where s.id = student_id
      and s.school_id = public.current_staff_school_id()
  )
);

create policy "Managers can update own school fee reminders"
on public.fee_reminders for update
using (
  school_id = public.current_staff_school_id()
  and public.current_staff_role() in ('admin', 'accountant')
)
with check (school_id = public.current_staff_school_id());
