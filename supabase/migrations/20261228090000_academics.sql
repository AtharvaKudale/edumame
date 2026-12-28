-- Academic years, terms, courses, subjects, batches and teacher allocation.

create table public.academic_years (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null references public.institutes (id) on delete restrict,
  name text not null check (length(trim(name)) between 1 and 60),
  starts_on date not null,
  ends_on date not null,
  is_current boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (institute_id, id),
  unique (institute_id, name),
  check (ends_on > starts_on),
  constraint academic_years_no_overlap
    exclude using gist (institute_id with =, daterange(starts_on, ends_on, '[]') with &&)
);
create unique index academic_years_one_current on public.academic_years (institute_id) where is_current;

create table public.academic_terms (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  academic_year_id uuid not null,
  name text not null check (length(trim(name)) between 1 and 60),
  starts_on date not null,
  ends_on date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (institute_id, id),
  unique (academic_year_id, name),
  foreign key (institute_id, academic_year_id) references public.academic_years (institute_id, id),
  check (ends_on > starts_on),
  constraint academic_terms_no_overlap
    exclude using gist (academic_year_id with =, daterange(starts_on, ends_on, '[]') with &&)
);
create index on public.academic_terms (institute_id, academic_year_id);

create table public.courses (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null references public.institutes (id) on delete restrict,
  code text not null check (length(trim(code)) between 1 and 30),
  name text not null check (length(trim(name)) between 1 and 150),
  description text,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (institute_id, id),
  unique (institute_id, code)
);

create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null references public.institutes (id) on delete restrict,
  code text not null check (length(trim(code)) between 1 and 30),
  name text not null check (length(trim(name)) between 1 and 150),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (institute_id, id),
  unique (institute_id, code)
);

create table public.course_subjects (
  institute_id uuid not null,
  course_id uuid not null,
  subject_id uuid not null,
  is_optional boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (course_id, subject_id),
  foreign key (institute_id, course_id) references public.courses (institute_id, id),
  foreign key (institute_id, subject_id) references public.subjects (institute_id, id)
);
create index on public.course_subjects (institute_id, subject_id);

create table public.batches (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  course_id uuid not null,
  academic_year_id uuid not null,
  name text not null check (length(trim(name)) between 1 and 80),
  capacity integer not null default 40 check (capacity between 1 and 1000),
  status text not null default 'active' check (status in ('active', 'completed', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (institute_id, id),
  -- Lets children prove that a subject belongs to the batch's course.
  unique (id, course_id),
  unique (academic_year_id, course_id, name),
  foreign key (institute_id, course_id) references public.courses (institute_id, id),
  foreign key (institute_id, academic_year_id) references public.academic_years (institute_id, id)
);
create index on public.batches (institute_id, course_id);

create table public.teacher_assignments (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  staff_id uuid not null,
  batch_id uuid not null,
  course_id uuid not null,
  subject_id uuid not null,
  starts_on date not null default current_date,
  ends_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (institute_id, id),
  foreign key (institute_id, staff_id) references public.staff_profiles (institute_id, id),
  foreign key (institute_id, batch_id) references public.batches (institute_id, id),
  foreign key (batch_id, course_id) references public.batches (id, course_id),
  foreign key (course_id, subject_id) references public.course_subjects (course_id, subject_id),
  check (ends_on is null or ends_on >= starts_on),
  constraint teacher_assignments_no_overlap exclude using gist
    (staff_id with =, batch_id with =, subject_id with =, daterange(starts_on, ends_on, '[]') with &&)
);
create index on public.teacher_assignments (institute_id, batch_id, subject_id);

-- The batch decides the course, so callers do not send it.
create function app.fill_batch_course() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  select course_id into new.course_id from public.batches
    where id = new.batch_id and institute_id = new.institute_id;
  return new;
end $$;
create trigger fill_course before insert or update on public.teacher_assignments
  for each row execute function app.fill_batch_course();

-- ---------------------------------------------------------------------------
-- The "assigned" scope
-- ---------------------------------------------------------------------------

create function app.teaching() returns table (batch_id uuid, subject_id uuid, staff_id uuid, institute_id uuid)
language sql stable security definer set search_path = '' as $$
  select a.batch_id, a.subject_id, a.staff_id, a.institute_id
  from public.staff_profiles s
  join public.teacher_assignments a on a.staff_id = s.id
  where s.user_id = (select auth.uid())
    and s.employment_status = 'active'
    and s.institute_id = any ((select app.member_institutes())::uuid[])
    and app.today(a.institute_id) >= a.starts_on
    and (a.ends_on is null or app.today(a.institute_id) <= a.ends_on)
$$;

create function app.teaches(p_batch uuid, p_subject uuid, p_permission text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from app.teaching() t
    where t.batch_id = p_batch and (p_subject is null or t.subject_id = p_subject)
      and t.institute_id = any ((select app.granted(p_permission, 'assigned'))::uuid[]))
$$;

-- Batches reached without the institute scope. Milestone 4 adds students and parents.
create function app.scope_batches(p_permission text)
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct t.batch_id), '{}') from app.teaching() t
  where t.institute_id = any ((select app.granted(p_permission, 'assigned'))::uuid[])
$$;

create function app.scope_courses(p_permission text)
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct b.course_id), '{}') from public.batches b
  where b.id = any ((select app.scope_batches(p_permission))::uuid[])
$$;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

select app.setup_table('academic_years', true);
select app.setup_table('academic_terms', true);
select app.setup_table('courses', true);
select app.setup_table('subjects', true);
select app.setup_table('course_subjects', true);
select app.setup_table('batches', true);
select app.setup_table('teacher_assignments', true);

create policy "Members read years" on public.academic_years for select to authenticated
  using (institute_id = any ((select app.member_institutes())::uuid[]));
create policy "Members read terms" on public.academic_terms for select to authenticated
  using (institute_id = any ((select app.member_institutes())::uuid[]));
create policy "Read courses" on public.courses for select to authenticated
  using (institute_id = any ((select app.granted('academics.read'))::uuid[])
    or id = any ((select app.scope_courses('academics.read'))::uuid[]));
create policy "Read course subjects" on public.course_subjects for select to authenticated
  using (institute_id = any ((select app.granted('academics.read'))::uuid[])
    or course_id = any ((select app.scope_courses('academics.read'))::uuid[]));
create policy "Read subjects" on public.subjects for select to authenticated
  using (institute_id = any ((select app.granted('academics.read'))::uuid[])
    or exists (select 1 from public.course_subjects cs where cs.subject_id = subjects.id
      and cs.course_id = any ((select app.scope_courses('academics.read'))::uuid[])));
create policy "Read batches" on public.batches for select to authenticated
  using (institute_id = any ((select app.granted('batches.read'))::uuid[])
    or id = any ((select app.scope_batches('batches.read'))::uuid[]));
create policy "Read allocations" on public.teacher_assignments for select to authenticated
  using (institute_id = any ((select app.granted('batches.read'))::uuid[])
    or batch_id = any ((select app.scope_batches('batches.read'))::uuid[]));

-- Simple master data: whoever holds the manage permission writes it directly.
create function app.manage_policy(p_table text, p_permission text, p_columns text)
returns void language plpgsql set search_path = '' as $$
begin
  execute format('create policy "Manage insert" on public.%I for insert to authenticated
    with check (institute_id = any ((select app.granted(%L))::uuid[]))', p_table, p_permission);
  execute format('create policy "Manage update" on public.%I for update to authenticated
    using (institute_id = any ((select app.granted(%L))::uuid[]))
    with check (institute_id = any ((select app.granted(%L))::uuid[]))', p_table, p_permission, p_permission);
  execute format('grant select, insert (institute_id, %s), update (%s) on public.%I to authenticated',
    p_columns, p_columns, p_table);
end $$;

select app.manage_policy('academic_years', 'academics.manage', 'name, starts_on, ends_on');
select app.manage_policy('academic_terms', 'academics.manage', 'academic_year_id, name, starts_on, ends_on');
select app.manage_policy('courses', 'academics.manage', 'code, name, description, archived_at');
select app.manage_policy('subjects', 'academics.manage', 'code, name, archived_at');
select app.manage_policy('course_subjects', 'academics.manage', 'course_id, subject_id, is_optional');
select app.manage_policy('batches', 'batches.manage', 'course_id, academic_year_id, name, capacity, status');
select app.manage_policy('teacher_assignments', 'teacher_assignments.manage',
  'staff_id, batch_id, subject_id, starts_on, ends_on');

-- A subject in use stays, because allocations reference it.
create policy "Manage delete" on public.course_subjects for delete to authenticated
  using (institute_id = any ((select app.granted('academics.manage'))::uuid[]));
grant delete on public.course_subjects to authenticated;

create function app.check_term_in_year() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.academic_years y where y.id = new.academic_year_id
      and new.starts_on >= y.starts_on and new.ends_on <= y.ends_on) then
    perform app.fail('invalid_input', 'The term must lie inside its academic year');
  end if;
  return new;
end $$;
create trigger term_in_year before insert or update on public.academic_terms
  for each row execute function app.check_term_in_year();

create function public.set_current_year(p_year_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_institute uuid;
begin
  select institute_id into v_institute from public.academic_years where id = p_year_id;
  if v_institute is null or not app.has(v_institute, 'academics.manage') then
    perform app.fail('not_found');
  end if;
  perform 1 from public.institutes where id = v_institute for update;
  update public.academic_years set is_current = false where institute_id = v_institute and is_current and id <> p_year_id;
  update public.academic_years set is_current = true where id = p_year_id and not is_current;
end $$;

-- Teacher names for people who may see an allocation, without opening profiles.
create function public.list_teachers(p_institute_id uuid)
returns table (staff_id uuid, full_name text, employee_no text)
language sql stable security definer set search_path = '' as $$
  select s.id, p.full_name, s.employee_no
  from public.staff_profiles s
  join public.profiles p on p.id = s.user_id
  join public.institute_memberships m on m.institute_id = s.institute_id and m.user_id = s.user_id
  join public.membership_roles r on r.membership_id = m.id and r.role_key = 'teacher'
  where s.institute_id = p_institute_id and s.employment_status = 'active' and m.status = 'active'
    and app.has(p_institute_id, 'teacher_assignments.manage')
  order by p.full_name
$$;

create function public.list_batch_teachers(p_batch_ids uuid[])
returns table (assignment_id uuid, batch_id uuid, subject_id uuid, subject_name text, staff_id uuid,
  full_name text, starts_on date, ends_on date)
language sql stable security definer set search_path = '' as $$
  select a.id, a.batch_id, a.subject_id, sb.name, a.staff_id, p.full_name, a.starts_on, a.ends_on
  from public.teacher_assignments a
  join public.staff_profiles s on s.id = a.staff_id
  join public.profiles p on p.id = s.user_id
  join public.subjects sb on sb.id = a.subject_id
  where a.batch_id = any (p_batch_ids)
    and (app.has(a.institute_id, 'batches.read') or a.batch_id = any ((select app.scope_batches('batches.read'))::uuid[]))
  order by sb.name, p.full_name
$$;

grant execute on function app.teaches(uuid, uuid, text), app.scope_batches(text), app.scope_courses(text)
  to authenticated;
grant execute on function public.set_current_year(uuid), public.list_teachers(uuid),
  public.list_batch_teachers(uuid[]) to authenticated;
