-- One row for each private school.
create table if not exists public.schools (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);

-- Links staff login accounts to exactly one school.
create table if not exists public.staff_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  school_id uuid not null references public.schools(id) on delete cascade,
  role text not null default 'staff',
  created_at timestamptz not null default now()
);

create table if not exists public.students (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  name text not null,
  class_name text not null,
  parent_phone text not null,
  monthly_fee numeric(12,2) not null check (monthly_fee >= 0),
  created_at timestamptz not null default now()
);

create index if not exists index_students_school_id on public.students(school_id);

alter table public.schools enable row level security;
alter table public.staff_members enable row level security;
alter table public.students enable row level security;

-- Users can read only their own staff-to-school link.
create policy "Staff can read their own membership"
on public.staff_members for select
using (auth.uid() = user_id);

-- Users can read their own school's basic details.
create policy "Staff can read own school"
on public.schools for select
using (
  exists (
    select 1 from public.staff_members sm
    where sm.user_id = auth.uid()
      and sm.school_id = schools.id
  )
);

-- The helper function returns the current staff user's school.
create or replace function public.current_staff_school_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select school_id
  from public.staff_members
  where user_id = auth.uid()
  limit 1
$$;

-- Students are visible and changeable only inside the staff user's school.
create policy "Staff can read own school students"
on public.students for select
using (school_id = public.current_staff_school_id());

create policy "Staff can insert own school students"
ON public.students for insert
with check (school_id = public.current_staff_school_id());

create policy "Staff can update own school students"
ON public.students for update
using (school_id = public.current_staff_school_id())
with check (school_id = public.current_staff_school_id());

create policy "Staff can delete own school students"
ON public.students for delete
using (school_id = public.current_staff_school_id());

-- Create the first school and assign existing Supabase users to it.
-- You can change "My Private School" to the real school name.
insert into public.schools (name)
select 'My Private School'
where not exists (select 1 from public.schools);

insert into public.staff_members (user_id, school_id, role)
select auth_users.id,
       (select id from public.schools order by created_at limit 1),
       'admin'
from auth.users auth_users
left join public.staff_members existing on existing.user_id = auth_users.id
where existing.user_id is null;
