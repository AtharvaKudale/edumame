-- Branch manager, receptionist and librarian. A branch manager has the new scope "branch": the records that belong to
-- the batches of the branch in the own staff record. Without a branch there, a branch manager sees nothing.
insert into public.roles (key, name) values
  ('branch_manager', 'Branch manager'), ('receptionist', 'Receptionist'), ('librarian', 'Librarian');

alter table public.role_permissions drop constraint role_permissions_scope_check,
  add constraint role_permissions_scope_check check (scope in ('institute', 'branch', 'assigned', 'own', 'linked'));

insert into public.role_permissions (role_key, permission_key, scope) values
  ('branch_manager', 'institute.read', 'institute'), ('branch_manager', 'calendar.read', 'institute'),
  ('branch_manager', 'announcements.read', 'own'), ('branch_manager', 'notifications.read', 'own'),
  ('branch_manager', 'staff_leave.request', 'own'), ('branch_manager', 'academics.read', 'institute'),
  ('branch_manager', 'staff.read', 'branch'), ('branch_manager', 'batches.read', 'branch'),
  ('branch_manager', 'timetable.read', 'branch'), ('branch_manager', 'students.read', 'branch'),
  ('branch_manager', 'guardians.read', 'branch'), ('branch_manager', 'enrollments.read', 'branch'),
  ('branch_manager', 'attendance.read', 'branch'), ('branch_manager', 'leave.read', 'branch'),
  ('branch_manager', 'leave.decide', 'branch'), ('branch_manager', 'invoices.read', 'branch'),
  ('branch_manager', 'payments.read', 'branch'),
  ('receptionist', 'institute.read', 'institute'), ('receptionist', 'calendar.read', 'institute'),
  ('receptionist', 'announcements.read', 'own'), ('receptionist', 'notifications.read', 'own'),
  ('receptionist', 'staff_leave.request', 'own'), ('receptionist', 'academics.read', 'institute'),
  ('receptionist', 'batches.read', 'institute'), ('receptionist', 'enquiries.read', 'institute'),
  ('receptionist', 'enquiries.manage', 'institute'), ('receptionist', 'applications.read', 'institute'),
  ('receptionist', 'students.read', 'institute'), ('receptionist', 'guardians.read', 'institute'),
  ('receptionist', 'enrollments.read', 'institute'),
  ('librarian', 'institute.read', 'institute'), ('librarian', 'calendar.read', 'institute'),
  ('librarian', 'announcements.read', 'own'), ('librarian', 'notifications.read', 'own'),
  ('librarian', 'staff_leave.request', 'own'), ('librarian', 'academics.read', 'institute'),
  ('librarian', 'batches.read', 'institute'), ('librarian', 'students.read', 'institute'),
  ('librarian', 'enrollments.read', 'institute');

-- ---------------------------------------------------------------------------
-- The branch scope
-- ---------------------------------------------------------------------------

create function app.my_branches(p_permission text)
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(s.branch_id), '{}') from public.staff_profiles s
  where s.user_id = (select auth.uid()) and s.employment_status = 'active' and s.branch_id is not null
    and s.institute_id = any ((select app.granted(p_permission, 'branch'))::uuid[])
$$;

create function app.branch_batches(p_permission text)
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(b.id), '{}') from public.batches b
  where b.branch_id = any ((select app.my_branches(p_permission))::uuid[])
$$;

create function app.branch_enrollments(p_permission text)
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(e.id), '{}') from public.enrollments e
  where e.batch_id = any ((select app.branch_batches(p_permission))::uuid[])
$$;

create function app.branch_students(p_permission text)
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct e.student_id), '{}') from public.enrollments e
  where e.batch_id = any ((select app.branch_batches(p_permission))::uuid[]) and e.status <> 'withdrawn'
$$;

-- A function, because the rules of guardians and of their links must not read each other.
create function app.branch_guardians(p_permission text)
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct sg.guardian_id), '{}') from public.student_guardians sg
  where sg.student_id = any ((select app.branch_students(p_permission))::uuid[])
$$;

create function app.branch_staff(p_permission text)
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(s.user_id), '{}') from public.staff_profiles s
  where s.branch_id = any ((select app.my_branches(p_permission))::uuid[])
$$;

-- The three helpers behind most read rules now include the branch.
create or replace function app.scope_batches(p_permission text)
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct x.batch_id), '{}') || app.branch_batches(p_permission) from (
    select t.batch_id from app.teaching() t
    where t.institute_id = any ((select app.granted(p_permission, 'assigned'))::uuid[])
    union all
    select e.batch_id from public.enrollments e
    where e.student_id = any ((select app.family_students(p_permission))::uuid[]) and e.status <> 'withdrawn'
  ) x
$$;

create or replace function app.scope_enrollments(p_permission text)
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct e.id), '{}') || app.branch_enrollments(p_permission) from public.enrollments e
  where e.student_id = any ((select app.family_students(p_permission))::uuid[])
    or e.batch_id in (select t.batch_id from app.teaching() t
      where t.institute_id = any ((select app.granted(p_permission, 'assigned'))::uuid[]))
$$;

create or replace function app.scope_students(p_permission text)
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct e.student_id), '{}') || app.family_students(p_permission)
    || app.branch_students(p_permission)
  from public.enrollments e
  where e.batch_id in (select t.batch_id from app.teaching() t
    where t.institute_id = any ((select app.granted(p_permission, 'assigned'))::uuid[]))
$$;

create policy "Branch managers read guardians" on public.guardians for select to authenticated
  using (id = any ((select app.branch_guardians('guardians.read'))::uuid[]));
create policy "Branch managers read guardian links" on public.student_guardians for select to authenticated
  using (student_id = any ((select app.branch_students('guardians.read'))::uuid[]));
create policy "Branch managers read sessions" on public.attendance_sessions for select to authenticated
  using (status = 'submitted' and batch_id = any ((select app.branch_batches('attendance.read'))::uuid[]));
create policy "Branch managers read records" on public.attendance_records for select to authenticated
  using (enrollment_id = any ((select app.branch_enrollments('attendance.read'))::uuid[])
    and exists (select 1 from public.attendance_sessions s where s.id = session_id and s.status = 'submitted'));
create policy "Branch managers read invoices" on public.student_invoices for select to authenticated
  using (enrollment_id = any ((select app.branch_enrollments('invoices.read'))::uuid[]));
create policy "Branch managers read payments" on public.payments for select to authenticated
  using (invoice_id in (select i.id from public.student_invoices i
    where i.enrollment_id = any ((select app.branch_enrollments('payments.read'))::uuid[])));
create policy "Branch managers read staff" on public.staff_profiles for select to authenticated
  using (branch_id = any ((select app.my_branches('staff.read'))::uuid[]));
-- Names of the staff of the branch. The membership must be in the institute of the branch.
create policy "Branch managers read staff memberships" on public.institute_memberships for select to authenticated
  using (exists (select 1 from public.staff_profiles s where s.institute_id = institute_memberships.institute_id
    and s.user_id = institute_memberships.user_id and s.branch_id = any ((select app.my_branches('staff.read'))::uuid[])));
create policy "Branch managers read staff roles" on public.membership_roles for select to authenticated
  using (exists (select 1 from public.institute_memberships m join public.staff_profiles s
      on s.institute_id = m.institute_id and s.user_id = m.user_id
    where m.id = membership_id and s.branch_id = any ((select app.my_branches('staff.read'))::uuid[])));
create policy "Branch managers read staff names" on public.profiles for select to authenticated
  using (id = any ((select app.branch_staff('staff.read'))::uuid[]));

revoke execute on function app.my_branches(text), app.branch_batches(text), app.branch_enrollments(text),
  app.branch_students(text), app.branch_staff(text), app.branch_guardians(text) from public, anon;
grant execute on function app.my_branches(text), app.branch_batches(text), app.branch_enrollments(text),
  app.branch_students(text), app.branch_staff(text), app.branch_guardians(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Lists of roles in older functions
-- ---------------------------------------------------------------------------

create or replace function app.is_staff(p_institute uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.institute_memberships m
    join public.membership_roles r on r.membership_id = m.id
    where m.institute_id = p_institute and m.user_id = (select auth.uid()) and m.status = 'active'
      and r.role_key not in ('student', 'parent'))
$$;

create or replace function public.list_admission_owners(p_institute_id uuid)
returns table (user_id uuid, full_name text)
language sql stable security definer set search_path = '' as $$
  select distinct p.id, p.full_name from public.institute_memberships m
  join public.profiles p on p.id = m.user_id
  join public.membership_roles r on r.membership_id = m.id
    and r.role_key in ('admission_staff', 'administrator', 'receptionist')
  where m.institute_id = p_institute_id and m.status = 'active' and app.has(p_institute_id, 'enquiries.read')
  order by 2
$$;

alter table public.announcements drop constraint announcements_audience_roles_check,
  add constraint announcements_audience_roles_check check (audience_roles <@ array['administrator', 'branch_manager',
    'admission_staff', 'receptionist', 'accountant', 'teacher', 'librarian', 'student', 'parent']);
