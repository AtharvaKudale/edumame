-- Daily attendance of staff, and their leave applications.
insert into public.permissions (key, description) values
  ('staff_attendance.manage', 'Record and view attendance of staff'),
  ('staff_leave.decide', 'View and decide leave applications of staff'),
  ('staff_leave.request', 'Apply for own leave as staff and view own attendance');
insert into public.role_permissions (role_key, permission_key, scope) values
  ('administrator', 'staff_attendance.manage', 'institute'),
  ('administrator', 'staff_leave.decide', 'institute'),
  ('administrator', 'staff_leave.request', 'own'),
  ('admission_staff', 'staff_leave.request', 'own'),
  ('accountant', 'staff_leave.request', 'own'),
  ('teacher', 'staff_leave.request', 'own');

create table public.staff_attendance (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  staff_id uuid not null,
  held_on date not null,
  status text not null check (status in ('present', 'half_day', 'absent', 'leave')),
  remarks text check (length(remarks) <= 300),
  marked_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (staff_id, held_on),
  foreign key (institute_id, staff_id) references public.staff_profiles (institute_id, id)
);
create index on public.staff_attendance (institute_id, held_on);

create table public.staff_leave_requests (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  staff_id uuid not null,
  kind text not null check (kind in ('casual', 'sick', 'earned', 'unpaid', 'other')),
  starts_on date not null,
  ends_on date not null,
  reason text not null check (length(trim(reason)) between 3 and 500),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  decided_by uuid references public.profiles (id) on delete set null,
  decided_at timestamptz,
  decision_note text check (length(decision_note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (institute_id, staff_id) references public.staff_profiles (institute_id, id),
  check (ends_on between starts_on and starts_on + 180),
  constraint staff_leave_no_overlap exclude using gist
    (staff_id with =, daterange(starts_on, ends_on, '[]') with &&) where (status in ('pending', 'approved'))
);
create index on public.staff_leave_requests (institute_id, status, starts_on);

-- The own staff records of the signed-in user, where the role allows it.
create function app.own_staff(p_permission text)
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(s.id), '{}') from public.staff_profiles s
  where s.user_id = (select auth.uid()) and s.employment_status = 'active'
    and s.institute_id = any ((select app.granted(p_permission, 'own'))::uuid[])
$$;

create function app.administrators(p_institute uuid)
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(m.user_id), '{}') from public.institute_memberships m
  join public.membership_roles r on r.membership_id = m.id
  where m.institute_id = p_institute and m.status = 'active' and r.role_key = 'administrator'
$$;

create function public.save_staff_attendance(p_institute_id uuid, p_held_on date, p_records jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_count int;
begin
  perform app.require(p_institute_id, 'staff_attendance.manage');
  if p_held_on is null or p_held_on > app.today(p_institute_id) then
    perform app.fail('invalid_input', 'Attendance cannot be taken for a future date');
  end if;
  if jsonb_typeof(p_records) is distinct from 'array' or jsonb_array_length(p_records) not between 1 and 1000 then
    perform app.fail('invalid_input', 'Choose a status for at least one person');
  end if;
  if exists (select 1 from jsonb_to_recordset(p_records) as r(staff_id uuid)
      where not exists (select 1 from public.staff_profiles s where s.id = r.staff_id and s.institute_id = p_institute_id
        and p_held_on between coalesce(s.joined_on, '-infinity') and coalesce(s.left_on, 'infinity'))) then
    perform app.fail('invalid_input', 'The list has a person who did not work here on this date');
  end if;
  insert into public.staff_attendance as a (institute_id, staff_id, held_on, status, remarks, marked_by)
    select p_institute_id, r.staff_id, p_held_on, r.status, nullif(trim(r.remarks), ''), auth.uid()
    from jsonb_to_recordset(p_records) as r(staff_id uuid, status text, remarks text)
    on conflict (staff_id, held_on) do update
      set status = excluded.status, remarks = excluded.remarks, marked_by = excluded.marked_by
      where (a.status, a.remarks) is distinct from (excluded.status, excluded.remarks);
  get diagnostics v_count = row_count;
  return v_count;
exception when check_violation or not_null_violation or cardinality_violation then
  perform app.fail('invalid_input', 'Choose one status for each person');
end $$;

create function public.request_staff_leave(p_institute_id uuid, p_kind text, p_starts_on date, p_ends_on date, p_reason text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  s public.staff_profiles;
  v_id uuid;
begin
  select * into s from public.staff_profiles
    where institute_id = p_institute_id and id = any (app.own_staff('staff_leave.request'));
  if not found then
    perform app.fail('not_permitted', 'Ask the administrator to add your staff record first');
  end if;
  if p_starts_on < app.today(p_institute_id) - 30 then
    perform app.fail('invalid_input', 'Leave can start at most 30 days ago');
  end if;
  insert into public.staff_leave_requests (institute_id, staff_id, kind, starts_on, ends_on, reason)
    values (p_institute_id, s.id, p_kind, p_starts_on, p_ends_on, trim(p_reason)) returning id into v_id;
  perform app.notify(p_institute_id, array_remove(app.administrators(p_institute_id), auth.uid()), 'attendance',
    'Staff leave: ' || (select full_name from public.profiles where id = s.user_id),
    to_char(p_starts_on, 'DD Mon YYYY') || ' to ' || to_char(p_ends_on, 'DD Mon YYYY'), '/staff-leave', 'staff-leave:' || v_id);
  return v_id;
exception
  when exclusion_violation then
    perform app.fail('duplicate', 'There is already an application for some of these days');
  when check_violation or not_null_violation then
    perform app.fail('invalid_input', 'Enter a type, a reason, and an end date up to 180 days after the start');
end $$;

create function public.decide_staff_leave(p_leave_id uuid, p_decision text, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v public.staff_leave_requests;
  v_user uuid;
begin
  select * into v from public.staff_leave_requests where id = p_leave_id for update;
  if not found or not app.has(v.institute_id, 'staff_leave.decide') then
    perform app.fail('not_found');
  end if;
  select user_id into v_user from public.staff_profiles where id = v.staff_id;
  -- An institute with one administrator has nobody else to ask.
  if v_user = auth.uid() and cardinality(app.administrators(v.institute_id)) > 1 then
    perform app.fail('not_permitted', 'Another administrator decides about your own leave');
  end if;
  if v.status <> 'pending' then
    perform app.fail('invalid_state', 'This application already has a decision');
  end if;
  if p_decision is null or p_decision not in ('approved', 'rejected') then
    perform app.fail('invalid_input');
  end if;
  if p_decision = 'rejected' and length(trim(coalesce(p_note, ''))) < 3 then
    perform app.fail('invalid_input', 'Give a reason');
  end if;
  update public.staff_leave_requests set status = p_decision, decided_by = auth.uid(), decided_at = now(),
    decision_note = nullif(trim(coalesce(p_note, '')), '') where id = v.id;
  perform app.notify(v.institute_id, array_remove(array[v_user], auth.uid()), 'attendance', 'Leave ' || p_decision,
    to_char(v.starts_on, 'DD Mon YYYY') || ' to ' || to_char(v.ends_on, 'DD Mon YYYY'), '/staff-leave',
    'staff-leave-decision:' || v.id);
end $$;

create function public.cancel_staff_leave(p_leave_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.staff_leave_requests;
begin
  select * into v from public.staff_leave_requests where id = p_leave_id for update;
  if not found or not (v.staff_id = any (app.own_staff('staff_leave.request'))
      or app.has(v.institute_id, 'staff_leave.decide')) then
    perform app.fail('not_found');
  end if;
  if not (v.status = 'pending' or (v.status = 'approved' and v.starts_on > app.today(v.institute_id))) then
    perform app.fail('invalid_state', 'This leave can no longer be cancelled');
  end if;
  update public.staff_leave_requests set status = 'cancelled' where id = v.id;
end $$;

select app.setup_table('staff_attendance', true);
select app.setup_table('staff_leave_requests', true);
create policy "Read staff attendance" on public.staff_attendance for select to authenticated
  using (institute_id = any ((select app.granted('staff_attendance.manage'))::uuid[])
    or staff_id = any ((select app.own_staff('staff_leave.request'))::uuid[]));
create policy "Read staff leave" on public.staff_leave_requests for select to authenticated
  using (institute_id = any ((select app.granted('staff_leave.decide'))::uuid[])
    or staff_id = any ((select app.own_staff('staff_leave.request'))::uuid[]));
grant select on public.staff_attendance, public.staff_leave_requests to authenticated;
revoke execute on function app.own_staff(text), app.administrators(uuid) from public, anon;
grant execute on function app.own_staff(text) to authenticated;
revoke execute on function public.save_staff_attendance(uuid, date, jsonb),
  public.request_staff_leave(uuid, text, date, date, text), public.decide_staff_leave(uuid, text, text),
  public.cancel_staff_leave(uuid) from public, anon;
grant execute on function public.save_staff_attendance(uuid, date, jsonb),
  public.request_staff_leave(uuid, text, date, date, text), public.decide_staff_leave(uuid, text, text),
  public.cancel_staff_leave(uuid) to authenticated;

-- Runs as the caller, so RLS decides which people are counted.
create function public.staff_attendance_summary(p_institute_id uuid, p_from date, p_to date)
returns table (staff_id uuid, present int, half_day int, absent int, on_leave int)
language sql stable security invoker set search_path = '' as $$
  select a.staff_id, count(*) filter (where a.status = 'present')::int, count(*) filter (where a.status = 'half_day')::int,
    count(*) filter (where a.status = 'absent')::int, count(*) filter (where a.status = 'leave')::int
  from public.staff_attendance a
  where a.institute_id = p_institute_id and a.held_on between p_from and p_to
  group by a.staff_id
$$;
revoke execute on function public.staff_attendance_summary(uuid, date, date) from public, anon;
grant execute on function public.staff_attendance_summary(uuid, date, date) to authenticated;
