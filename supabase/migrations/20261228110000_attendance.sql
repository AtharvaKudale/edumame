-- Milestone 5: timetables, academic calendar and attendance.

-- Batch and subject pairs the user teaches, for a permission held at the assigned scope.
create function app.teaching_pairs(p_permission text)
returns table (batch_id uuid, subject_id uuid)
language sql stable security definer set search_path = '' as $$
  select t.batch_id, t.subject_id from app.teaching() t
  where t.institute_id = any ((select app.granted(p_permission, 'assigned'))::uuid[])
$$;

-- Enrollments of the user or of linked children. Teachers get nothing from this one.
create function app.family_enrollments(p_permission text)
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(e.id), '{}') from public.enrollments e
  where e.student_id = any ((select app.family_students(p_permission))::uuid[])
$$;

create function app.is_staff(p_institute uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.institute_memberships m
    join public.membership_roles r on r.membership_id = m.id
    where m.institute_id = p_institute and m.user_id = (select auth.uid()) and m.status = 'active'
      and r.role_key in ('administrator', 'admission_staff', 'accountant', 'teacher'))
$$;
grant execute on function app.teaching_pairs(text), app.family_enrollments(text), app.is_staff(uuid)
  to authenticated;

-- ---------------------------------------------------------------------------
-- Timetables
-- ---------------------------------------------------------------------------

create table public.timetables (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  batch_id uuid not null,
  effective_from date not null,
  effective_to date,
  status text not null default 'draft' check (status in ('draft', 'published')),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (institute_id, id),
  foreign key (institute_id, batch_id) references public.batches (institute_id, id),
  check (effective_to is null or effective_to >= effective_from),
  constraint timetables_no_overlap exclude using gist
    (batch_id with =, daterange(effective_from, effective_to, '[]') with &&) where (status = 'published')
);
create index on public.timetables (institute_id, batch_id);

create table public.timetable_entries (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  timetable_id uuid not null,
  weekday smallint not null check (weekday between 1 and 7),
  starts_at time not null,
  ends_at time not null,
  subject_id uuid not null,
  staff_id uuid not null,
  room text check (length(room) <= 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (institute_id, id),
  foreign key (institute_id, timetable_id) references public.timetables (institute_id, id) on delete cascade,
  foreign key (institute_id, subject_id) references public.subjects (institute_id, id),
  foreign key (institute_id, staff_id) references public.staff_profiles (institute_id, id),
  check (ends_at > starts_at),
  constraint timetable_entries_no_overlap exclude using gist (timetable_id with =, weekday with =,
    int4range(extract(epoch from starts_at)::int, extract(epoch from ends_at)::int) with &&)
);
create index on public.timetable_entries (institute_id, staff_id);
create index on public.timetable_entries (institute_id, subject_id);

create function app.lock_published_timetable() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.timetables
             where id = coalesce(new.timetable_id, old.timetable_id) and status = 'published') then
    perform app.fail('invalid_state', 'A published timetable cannot change. Copy it to a new draft.');
  end if;
  return coalesce(new, old);
end $$;
create trigger lock_published before insert or update or delete on public.timetable_entries
  for each row execute function app.lock_published_timetable();

create function public.publish_timetable(p_timetable_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v public.timetables;
  v_problem text;
begin
  select * into v from public.timetables where id = p_timetable_id;
  if not found or not app.has(v.institute_id, 'timetable.manage') then
    perform app.fail('not_found');
  end if;
  -- Publishing is serialized per institute, so two timetables cannot pass the clash check together.
  perform 1 from public.institutes where id = v.institute_id for update;
  select * into v from public.timetables where id = p_timetable_id;
  if v.status <> 'draft' then
    perform app.fail('invalid_state', 'This timetable is already published');
  end if;
  if not exists (select 1 from public.timetable_entries where timetable_id = v.id) then
    perform app.fail('invalid_state', 'Add at least one class first');
  end if;

  select format('%s is not allocated to %s in this batch', p.full_name, s.name) into v_problem
  from public.timetable_entries e
  join public.staff_profiles sp on sp.id = e.staff_id
  join public.profiles p on p.id = sp.user_id
  join public.subjects s on s.id = e.subject_id
  where e.timetable_id = v.id and not exists (
    select 1 from public.teacher_assignments a
    where a.staff_id = e.staff_id and a.batch_id = v.batch_id and a.subject_id = e.subject_id
      and daterange(a.starts_on, a.ends_on, '[]') @> greatest(v.effective_from, app.today(v.institute_id)))
  limit 1;
  if v_problem is not null then
    perform app.fail('invalid_state', v_problem);
  end if;

  -- The new timetable replaces the open one from its first day.
  update public.timetables set effective_to = v.effective_from - 1
    where batch_id = v.batch_id and status = 'published' and effective_from < v.effective_from
      and (effective_to is null or effective_to >= v.effective_from);

  select format('%s clashes with %s %s at %s',
      case when o.staff_id = e.staff_id then 'A teacher' else 'Room ' || e.room end,
      c.name, b.name, to_char(o.starts_at, 'HH24:MI')) into v_problem
  from public.timetable_entries e
  join public.timetable_entries o on o.institute_id = e.institute_id and o.timetable_id <> e.timetable_id
    and o.weekday = e.weekday and o.starts_at < e.ends_at and o.ends_at > e.starts_at
    and (o.staff_id = e.staff_id or lower(trim(o.room)) = lower(trim(e.room)))
  join public.timetables t on t.id = o.timetable_id and t.status = 'published' and t.batch_id <> v.batch_id
    and daterange(t.effective_from, t.effective_to, '[]') && daterange(v.effective_from, v.effective_to, '[]')
  join public.batches b on b.id = t.batch_id
  join public.courses c on c.id = b.course_id
  where e.timetable_id = v.id limit 1;
  if v_problem is not null then
    perform app.fail('duplicate', v_problem);
  end if;

  update public.timetables set status = 'published', published_at = now() where id = v.id;
exception when exclusion_violation then
  perform app.fail('duplicate', 'Another published timetable covers these dates');
end $$;

create function public.copy_timetable(p_timetable_id uuid, p_effective_from date)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v public.timetables;
  v_id uuid;
begin
  select * into v from public.timetables where id = p_timetable_id;
  if not found or not app.has(v.institute_id, 'timetable.manage') then
    perform app.fail('not_found');
  end if;
  insert into public.timetables (institute_id, batch_id, effective_from)
    values (v.institute_id, v.batch_id, p_effective_from) returning id into v_id;
  insert into public.timetable_entries (institute_id, timetable_id, weekday, starts_at, ends_at, subject_id, staff_id, room)
    select institute_id, v_id, weekday, starts_at, ends_at, subject_id, staff_id, room
    from public.timetable_entries where timetable_id = v.id;
  return v_id;
end $$;

-- ---------------------------------------------------------------------------
-- Calendar
-- ---------------------------------------------------------------------------

create table public.academic_events (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null references public.institutes (id) on delete restrict,
  title text not null check (length(trim(title)) between 1 and 150),
  description text check (length(description) <= 2000),
  kind text not null check (kind in ('holiday', 'exam', 'event')),
  starts_on date not null,
  ends_on date not null,
  audience text not null default 'everyone' check (audience in ('everyone', 'staff')),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (institute_id, id),
  check (ends_on >= starts_on)
);
create index on public.academic_events (institute_id, starts_on);

create function app.is_holiday(p_institute uuid, p_on date)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.academic_events
    where institute_id = p_institute and kind = 'holiday' and audience = 'everyone'
      and published_at is not null and p_on between starts_on and ends_on)
$$;

-- ---------------------------------------------------------------------------
-- Attendance
-- ---------------------------------------------------------------------------

create table public.attendance_sessions (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  batch_id uuid not null,
  subject_id uuid not null,
  timetable_entry_id uuid,
  held_on date not null,
  status text not null default 'draft' check (status in ('draft', 'submitted')),
  taken_by uuid references public.profiles (id) on delete set null,
  submitted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (institute_id, id),
  constraint attendance_sessions_once unique nulls not distinct (batch_id, held_on, subject_id, timetable_entry_id),
  foreign key (institute_id, batch_id) references public.batches (institute_id, id),
  foreign key (institute_id, subject_id) references public.subjects (institute_id, id),
  foreign key (institute_id, timetable_entry_id) references public.timetable_entries (institute_id, id),
  check ((status = 'submitted') = (submitted_at is not null))
);
create index on public.attendance_sessions (institute_id, held_on);

create table public.attendance_records (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  session_id uuid not null,
  enrollment_id uuid not null,
  status text not null check (status in ('present', 'absent', 'late', 'excused')),
  remarks text check (length(remarks) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (institute_id, id),
  unique (session_id, enrollment_id),
  foreign key (institute_id, session_id) references public.attendance_sessions (institute_id, id),
  foreign key (institute_id, enrollment_id) references public.enrollments (institute_id, id)
);
create index on public.attendance_records (institute_id, enrollment_id);

create table public.attendance_corrections (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  record_id uuid not null,
  from_status text not null,
  to_status text not null,
  reason text not null check (length(trim(reason)) between 3 and 500),
  corrected_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (institute_id, record_id) references public.attendance_records (institute_id, id)
);
create index on public.attendance_corrections (institute_id, record_id);
create trigger append_only before update or delete on public.attendance_corrections
  for each row execute function app.refuse_change();

-- p_records: [{"enrollment_id": "...", "status": "present", "remarks": null}]
create function public.save_attendance(p_batch_id uuid, p_subject_id uuid, p_held_on date, p_records jsonb,
  p_entry_id uuid default null, p_submit boolean default true, p_reason text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_institute uuid;
  v_session public.attendance_sessions;
  v_now timestamptz := now();
  v_missing int;
begin
  select institute_id into v_institute from public.batches where id = p_batch_id;
  if v_institute is null or not (app.has(v_institute, 'attendance.record')
      or app.teaches(p_batch_id, p_subject_id, 'attendance.record')) then
    perform app.fail('not_permitted');
  end if;
  if p_held_on > app.today(v_institute) then
    perform app.fail('invalid_input', 'Attendance cannot be taken for a future date');
  end if;
  if app.is_holiday(v_institute, p_held_on) then
    perform app.fail('invalid_state', 'This date is a holiday');
  end if;
  if not exists (select 1 from public.batches b join public.course_subjects cs on cs.course_id = b.course_id
                 where b.id = p_batch_id and cs.subject_id = p_subject_id) then
    perform app.fail('invalid_input', 'This subject is not part of the course');
  end if;
  if p_entry_id is not null and not exists (
    select 1 from public.timetable_entries e join public.timetables t on t.id = e.timetable_id
    where e.id = p_entry_id and t.batch_id = p_batch_id and e.subject_id = p_subject_id
      and t.status = 'published' and e.weekday = extract(isodow from p_held_on)
      and daterange(t.effective_from, t.effective_to, '[]') @> p_held_on) then
    perform app.fail('invalid_input', 'This class is not on the timetable for the date');
  end if;
  if jsonb_typeof(p_records) is distinct from 'array' then
    perform app.fail('invalid_input');
  end if;

  insert into public.attendance_sessions (institute_id, batch_id, subject_id, timetable_entry_id, held_on, taken_by)
    values (v_institute, p_batch_id, p_subject_id, p_entry_id, p_held_on, auth.uid())
    on conflict on constraint attendance_sessions_once do nothing;
  select * into v_session from public.attendance_sessions
    where batch_id = p_batch_id and held_on = p_held_on and subject_id = p_subject_id
      and timetable_entry_id is not distinct from p_entry_id
    for update;

  create temporary table if not exists pg_temp.incoming_attendance
    (enrollment_id uuid, status text, remarks text) on commit drop;
  truncate pg_temp.incoming_attendance;
  insert into pg_temp.incoming_attendance
    select enrollment_id, status, nullif(trim(remarks), '')
    from jsonb_to_recordset(p_records) as r(enrollment_id uuid, status text, remarks text);

  if exists (select 1 from pg_temp.incoming_attendance i where i.status is null
      or i.status not in ('present', 'absent', 'late', 'excused') or not exists (
        select 1 from public.enrollments e where e.id = i.enrollment_id and e.batch_id = p_batch_id
          and e.enrolled_on <= p_held_on and (e.ended_on is null or e.ended_on >= p_held_on))) then
    perform app.fail('invalid_input', 'The list has a student who was not in the batch on this date');
  end if;

  if v_session.status = 'submitted' then
    if not app.has(v_institute, 'attendance.correct') and v_now > v_session.submitted_at + make_interval(hours =>
        (select attendance_edit_hours from public.institute_settings where institute_id = v_institute)) then
      perform app.fail('window_closed', 'The edit window is over. Ask an administrator to correct it.');
    end if;
    if exists (select 1 from pg_temp.incoming_attendance i join public.attendance_records r
        on r.session_id = v_session.id and r.enrollment_id = i.enrollment_id and r.status <> i.status) then
      if length(trim(coalesce(p_reason, ''))) < 3 then
        perform app.fail('invalid_input', 'Give a reason for the change');
      end if;
      insert into public.attendance_corrections (institute_id, record_id, from_status, to_status, reason, corrected_by)
        select v_institute, r.id, r.status, i.status, trim(p_reason), auth.uid()
        from pg_temp.incoming_attendance i join public.attendance_records r
          on r.session_id = v_session.id and r.enrollment_id = i.enrollment_id and r.status <> i.status;
    end if;
  end if;

  insert into public.attendance_records (institute_id, session_id, enrollment_id, status, remarks)
    select v_institute, v_session.id, enrollment_id, status, remarks from pg_temp.incoming_attendance
    on conflict (session_id, enrollment_id) do update set status = excluded.status, remarks = excluded.remarks;

  if p_submit and v_session.status = 'draft' then
    select count(*) into v_missing from public.enrollments e
      where e.batch_id = p_batch_id and e.enrolled_on <= p_held_on
        and (e.ended_on is null or e.ended_on >= p_held_on)
        and not exists (select 1 from public.attendance_records r
          where r.session_id = v_session.id and r.enrollment_id = e.id);
    if v_missing > 0 then
      perform app.fail('invalid_input', format('%s students have no status', v_missing));
    end if;
    if not exists (select 1 from public.attendance_records where session_id = v_session.id) then
      perform app.fail('invalid_state', 'No student was enrolled on this date');
    end if;
    update public.attendance_sessions set status = 'submitted', submitted_at = v_now, taken_by = auth.uid()
      where id = v_session.id;
  end if;
  return v_session.id;
exception when unique_violation then
  perform app.fail('invalid_input', 'A student appears twice');
end $$;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

select app.setup_table('timetables', true);
select app.setup_table('timetable_entries', true);
select app.setup_table('academic_events', true);
select app.setup_table('attendance_sessions', true);
select app.setup_table('attendance_records');
select app.setup_table('attendance_corrections', true);

create policy "Read timetables" on public.timetables for select to authenticated
  using (institute_id = any ((select app.granted('timetable.manage'))::uuid[])
    or (status = 'published' and batch_id = any ((select app.scope_batches('timetable.read'))::uuid[])));
create policy "Read entries" on public.timetable_entries for select to authenticated
  using (institute_id = any ((select app.granted('timetable.manage'))::uuid[])
    or timetable_id in (select t.id from public.timetables t));
select app.manage_policy('timetables', 'timetable.manage', 'batch_id, effective_from, effective_to');
select app.manage_policy('timetable_entries', 'timetable.manage',
  'timetable_id, weekday, starts_at, ends_at, subject_id, staff_id, room');
create policy "Delete entries" on public.timetable_entries for delete to authenticated
  using (institute_id = any ((select app.granted('timetable.manage'))::uuid[]));
grant delete on public.timetable_entries to authenticated;

create function app.lock_timetable() returns trigger language plpgsql set search_path = '' as $$
begin
  if old.status = 'published' and new.batch_id <> old.batch_id then
    perform app.fail('invalid_state', 'A published timetable keeps its batch');
  end if;
  if old.status = 'published' and new.effective_from <> old.effective_from then
    perform app.fail('invalid_state', 'A published timetable keeps its start date');
  end if;
  return new;
end $$;
create trigger lock_timetable before update on public.timetables
  for each row execute function app.lock_timetable();

create policy "Read events" on public.academic_events for select to authenticated
  using (institute_id = any ((select app.granted('calendar.manage'))::uuid[])
    or (published_at is not null and institute_id = any ((select app.granted('calendar.read'))::uuid[])
      and (audience = 'everyone' or (select app.is_staff(institute_id)))));
select app.manage_policy('academic_events', 'calendar.manage',
  'title, description, kind, starts_on, ends_on, audience, published_at');

create policy "Read sessions" on public.attendance_sessions for select to authenticated
  using (institute_id = any ((select app.granted('attendance.read'))::uuid[])
    or (batch_id, subject_id) in (select p.batch_id, p.subject_id from app.teaching_pairs('attendance.read') p)
    or (status = 'submitted' and batch_id in (select e.batch_id from public.enrollments e
      where e.id = any ((select app.family_enrollments('attendance.read'))::uuid[]))));
create policy "Read records" on public.attendance_records for select to authenticated
  using (institute_id = any ((select app.granted('attendance.read'))::uuid[])
    or (enrollment_id = any ((select app.family_enrollments('attendance.read'))::uuid[])
      and exists (select 1 from public.attendance_sessions s where s.id = session_id and s.status = 'submitted'))
    or session_id in (select s.id from public.attendance_sessions s
      where (s.batch_id, s.subject_id) in (select p.batch_id, p.subject_id from app.teaching_pairs('attendance.read') p)));
create policy "Read corrections" on public.attendance_corrections for select to authenticated
  using (institute_id = any ((select app.granted('attendance.read'))::uuid[])
    or exists (select 1 from public.attendance_records r join public.attendance_sessions s on s.id = r.session_id
      where r.id = record_id
        and (s.batch_id, s.subject_id) in (select p.batch_id, p.subject_id from app.teaching_pairs('attendance.read') p)));
grant select on public.attendance_sessions, public.attendance_records, public.attendance_corrections to authenticated;

-- Totals follow the reader's own access. Excused classes do not count against a student.
create view public.attendance_totals with (security_invoker = true) as
  select r.institute_id, r.enrollment_id, s.subject_id, count(*)::int as classes,
    count(*) filter (where r.status = 'present')::int as present,
    count(*) filter (where r.status = 'late')::int as late,
    count(*) filter (where r.status = 'absent')::int as absent,
    count(*) filter (where r.status = 'excused')::int as excused
  from public.attendance_records r
  join public.attendance_sessions s on s.id = r.session_id and s.status = 'submitted'
  group by r.institute_id, r.enrollment_id, s.subject_id;
grant select on public.attendance_totals to authenticated;

-- One row per scheduled class, with names that RLS would hide from students.
create function public.list_timetable(p_institute_id uuid, p_on date, p_batch_id uuid default null,
  p_mine boolean default false)
returns table (entry_id uuid, batch_id uuid, batch_name text, weekday smallint, starts_at time, ends_at time,
  subject_id uuid, subject_name text, teacher_name text, room text)
language sql stable security definer set search_path = '' as $$
  select e.id, b.id, c.name || ' ' || b.name, e.weekday, e.starts_at, e.ends_at, s.id, s.name, p.full_name, e.room
  from public.timetable_entries e
  join public.timetables t on t.id = e.timetable_id and t.status = 'published'
    and daterange(t.effective_from, t.effective_to, '[]') @> p_on
  join public.batches b on b.id = t.batch_id
  join public.courses c on c.id = b.course_id
  join public.subjects s on s.id = e.subject_id
  join public.staff_profiles sp on sp.id = e.staff_id
  join public.profiles p on p.id = sp.user_id
  where e.institute_id = p_institute_id
    and (p_batch_id is null or b.id = p_batch_id)
    and (not p_mine or sp.user_id = (select auth.uid()))
    and (app.has(p_institute_id, 'timetable.read') or b.id = any ((select app.scope_batches('timetable.read'))::uuid[]))
  order by e.weekday, e.starts_at, 3
$$;

-- Classes of one day that the user may take attendance for.
create function public.list_attendance_classes(p_institute_id uuid, p_on date)
returns table (entry_id uuid, batch_id uuid, batch_name text, subject_id uuid, subject_name text,
  starts_at time, ends_at time, teacher_name text, session_status text)
language sql stable security definer set search_path = '' as $$
  select t.entry_id, t.batch_id, t.batch_name, t.subject_id, t.subject_name, t.starts_at, t.ends_at,
    t.teacher_name, a.status
  from public.list_timetable(p_institute_id, p_on) t
  left join public.attendance_sessions a on a.timetable_entry_id = t.entry_id and a.held_on = p_on
  where t.weekday = extract(isodow from p_on) and not app.is_holiday(p_institute_id, p_on)
    and (app.has(p_institute_id, 'attendance.record') or app.teaches(t.batch_id, t.subject_id, 'attendance.record'))
  order by t.starts_at, t.batch_name
$$;

-- The batches and subjects the signed-in teacher holds today.
create function public.list_my_classes()
returns table (batch_id uuid, batch_name text, course_id uuid, course_name text, subject_id uuid, subject_name text)
language sql stable security definer set search_path = '' as $$
  select distinct b.id, c.name || ' ' || b.name, c.id, c.name, s.id, s.name
  from app.teaching() t join public.batches b on b.id = t.batch_id
  join public.courses c on c.id = b.course_id join public.subjects s on s.id = t.subject_id
  where b.status = 'active' order by 2, 6
$$;
grant execute on function public.list_my_classes() to authenticated;

grant execute on function public.publish_timetable(uuid), public.copy_timetable(uuid, date),
  public.save_attendance(uuid, uuid, date, jsonb, uuid, boolean, text),
  public.list_timetable(uuid, date, uuid, boolean), public.list_attendance_classes(uuid, date) to authenticated;
