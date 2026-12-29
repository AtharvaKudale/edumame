-- Live classes run inside EduMame on a LiveKit video server. The database keeps the schedule, decides who may enter a
-- class and when, and records who joined. The web server then signs a pass for the video server.
insert into public.permissions (key, description) values
  ('live_classes.read', 'View live classes and recordings'),
  ('live_classes.manage', 'Schedule live classes and add recordings');
insert into public.role_permissions (role_key, permission_key, scope) values
  ('administrator', 'live_classes.read', 'institute'), ('administrator', 'live_classes.manage', 'institute'),
  ('branch_manager', 'live_classes.read', 'branch'),
  ('teacher', 'live_classes.read', 'assigned'), ('teacher', 'live_classes.manage', 'assigned'),
  ('student', 'live_classes.read', 'own'), ('parent', 'live_classes.read', 'linked');

create table public.live_classes (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  batch_id uuid not null,
  subject_id uuid not null,
  title text not null check (length(trim(title)) between 1 and 150),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  recording_url text check (recording_url ~ '^https://[^\s]+$' and length(recording_url) <= 1000),
  status text not null default 'scheduled' check (status in ('scheduled', 'cancelled')),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (institute_id, id),
  foreign key (institute_id, batch_id) references public.batches (institute_id, id),
  foreign key (institute_id, subject_id) references public.subjects (institute_id, id),
  check (ends_at > starts_at and ends_at <= starts_at + interval '8 hours')
);
create index on public.live_classes (institute_id, starts_at);
create index on public.live_classes (batch_id, starts_at);

create table public.live_class_joins (
  institute_id uuid not null,
  live_class_id uuid not null,
  enrollment_id uuid not null,
  joined_at timestamptz not null default now(),
  -- The teacher sent the student out. Entering is closed until the teacher lets the student in again.
  removed_at timestamptz,
  primary key (live_class_id, enrollment_id),
  foreign key (institute_id, live_class_id) references public.live_classes (institute_id, id),
  foreign key (institute_id, enrollment_id) references public.enrollments (institute_id, id)
);
create index on public.live_class_joins (enrollment_id);

select app.setup_table('live_classes', true);
select app.setup_table('live_class_joins');
create policy "Read live classes" on public.live_classes for select to authenticated
  using (institute_id = any ((select app.granted('live_classes.read'))::uuid[])
    or batch_id = any ((select app.scope_batches('live_classes.read'))::uuid[]));
create policy "Read who joined" on public.live_class_joins for select to authenticated
  using (institute_id = any ((select app.granted('live_classes.read'))::uuid[])
    or enrollment_id = any ((select app.scope_enrollments('live_classes.read'))::uuid[]));
grant select on public.live_classes to authenticated;
grant select on public.live_class_joins to authenticated;

create function app.can_run_live_class(p_institute uuid, p_batch uuid, p_subject uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select app.has(p_institute, 'live_classes.manage') or app.teaches(p_batch, p_subject, 'live_classes.manage')
$$;
create function app.managed_live_class(p_id uuid)
returns public.live_classes language plpgsql security definer set search_path = '' as $$
declare v public.live_classes;
begin
  select * into v from public.live_classes where id = p_id for update;
  if not found or not app.can_run_live_class(v.institute_id, v.batch_id, v.subject_id) then
    perform app.fail('not_found');
  end if;
  return v;
end $$;

create function public.schedule_live_class(p_batch_id uuid, p_subject_id uuid, p_title text, p_starts_at timestamptz,
  p_ends_at timestamptz)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_institute uuid;
  v_id uuid;
begin
  select b.institute_id into v_institute from public.batches b
    join public.course_subjects cs on cs.course_id = b.course_id and cs.subject_id = p_subject_id where b.id = p_batch_id;
  if v_institute is null or not app.can_run_live_class(v_institute, p_batch_id, p_subject_id) then
    perform app.fail('not_permitted', 'Choose a batch and subject that you teach');
  end if;
  if p_ends_at <= now() then
    perform app.fail('invalid_input', 'The class would already be over');
  end if;
  insert into public.live_classes (institute_id, batch_id, subject_id, title, starts_at, ends_at)
    values (v_institute, p_batch_id, p_subject_id, trim(p_title), p_starts_at, p_ends_at) returning id into v_id;
  perform app.notify(v_institute, app.family_accounts(app.batch_enrollments(array[p_batch_id])), 'announcement',
    'Live class: ' || trim(p_title), null, '/live-classes/' || v_id, 'live:' || v_id);
  return v_id;
exception when check_violation or not_null_violation then
  perform app.fail('invalid_input', 'Write a topic, and choose an end up to 8 hours after the start');
end $$;

create function public.change_live_class(p_id uuid, p_title text, p_starts_at timestamptz, p_ends_at timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.live_classes := app.managed_live_class(p_id);
begin
  if v.status <> 'scheduled' or v.ends_at <= now() then
    perform app.fail('invalid_state', 'This class is over or cancelled');
  end if;
  if p_ends_at <= now() then
    perform app.fail('invalid_input', 'The class would already be over');
  end if;
  update public.live_classes set title = trim(p_title), starts_at = p_starts_at, ends_at = p_ends_at where id = v.id;
  if v.starts_at <> p_starts_at then
    perform app.notify(v.institute_id, app.family_accounts(app.batch_enrollments(array[v.batch_id])), 'announcement',
      'New time for live class: ' || trim(p_title), null, '/live-classes/' || v.id,
      'live:' || v.id || ':' || extract(epoch from p_starts_at));
  end if;
exception when check_violation or not_null_violation then
  perform app.fail('invalid_input', 'Write a topic, and choose an end up to 8 hours after the start');
end $$;

create function public.cancel_live_class(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.live_classes := app.managed_live_class(p_id);
begin
  if v.status <> 'scheduled' or v.ends_at <= now() then
    perform app.fail('invalid_state', 'This class is over or cancelled');
  end if;
  update public.live_classes set status = 'cancelled' where id = v.id;
  perform app.notify(v.institute_id, app.family_accounts(app.batch_enrollments(array[v.batch_id])), 'announcement',
    'Live class cancelled: ' || v.title, null, '/live-classes/' || v.id, 'live-cancelled:' || v.id);
end $$;

create function public.set_live_class_recording(p_id uuid, p_url text)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.live_classes := app.managed_live_class(p_id);
begin
  if v.status <> 'scheduled' or v.starts_at > now() then
    perform app.fail('invalid_state', 'Add the recording after the class started');
  end if;
  update public.live_classes set recording_url = nullif(trim(p_url), '') where id = v.id;
exception when check_violation then
  perform app.fail('invalid_input', 'Use a link that starts with https://');
end $$;

-- Who the caller is in the classroom. The teacher may enter early. A student enters from 10 minutes before the start until
-- the end, and the join is recorded. The identity is the enrollment of a student or the account of a teacher.
create function public.enter_live_class(p_id uuid)
returns table (identity uuid, display_name text, is_host boolean)
language plpgsql security definer set search_path = '' as $$
declare
  v public.live_classes;
  v_student record;
  v_removed timestamptz;
begin
  select * into v from public.live_classes where id = p_id;
  if not found then
    perform app.fail('not_found');
  end if;
  if app.can_run_live_class(v.institute_id, v.batch_id, v.subject_id) then
    if v.status <> 'scheduled' or now() >= v.ends_at then
      perform app.fail('window_closed', 'This class is over or cancelled');
    end if;
    return query select auth.uid(), app.my_name(), true;
    return;
  end if;
  select e.id, s.full_name into v_student from public.enrollments e join public.students s on s.id = e.student_id
    where e.batch_id = v.batch_id and e.status = 'active' and s.user_id = auth.uid()
      and v.institute_id = any (app.granted('live_classes.read', 'own'));
  if v_student.id is null then
    perform app.fail('not_found');
  end if;
  if v.status <> 'scheduled' or now() < v.starts_at - interval '10 minutes' or now() >= v.ends_at then
    perform app.fail('window_closed', 'You can join from 10 minutes before the start until the end');
  end if;
  select removed_at into v_removed from public.live_class_joins where live_class_id = v.id and enrollment_id = v_student.id;
  if v_removed is not null then
    perform app.fail('not_permitted', 'The teacher removed you from this class');
  end if;
  insert into public.live_class_joins (institute_id, live_class_id, enrollment_id)
    values (v.institute_id, v.id, v_student.id) on conflict do nothing;
  return query select v_student.id, v_student.full_name, false;
end $$;

-- Only the people who run a class control it. The web server asks this before it changes anything in the room.
create function public.runs_live_class(p_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select app.can_run_live_class(institute_id, batch_id, subject_id) from public.live_classes where id = p_id), false)
$$;

create function public.set_live_class_removed(p_id uuid, p_enrollment_id uuid, p_is_removed boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.live_classes := app.managed_live_class(p_id);
begin
  update public.live_class_joins set removed_at = case when p_is_removed then now() end
    where live_class_id = v.id and enrollment_id = p_enrollment_id;
  if not found then
    perform app.fail('not_found');
  end if;
end $$;

-- Ends the class now, so nobody can enter again.
create function public.finish_live_class(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.live_classes := app.managed_live_class(p_id);
begin
  if v.status <> 'scheduled' then
    perform app.fail('invalid_state', 'This class is cancelled');
  end if;
  update public.live_classes set starts_at = least(starts_at, now() - interval '1 minute'), ends_at = least(ends_at, now())
    where id = v.id;
end $$;

revoke execute on function app.can_run_live_class(uuid, uuid, uuid), app.managed_live_class(uuid),
  public.schedule_live_class(uuid, uuid, text, timestamptz, timestamptz),
  public.change_live_class(uuid, text, timestamptz, timestamptz), public.cancel_live_class(uuid),
  public.set_live_class_recording(uuid, text), public.enter_live_class(uuid), public.runs_live_class(uuid),
  public.set_live_class_removed(uuid, uuid, boolean), public.finish_live_class(uuid) from public, anon;
grant execute on function public.schedule_live_class(uuid, uuid, text, timestamptz, timestamptz),
  public.change_live_class(uuid, text, timestamptz, timestamptz), public.cancel_live_class(uuid),
  public.set_live_class_recording(uuid, text), public.enter_live_class(uuid), public.runs_live_class(uuid),
  public.set_live_class_removed(uuid, uuid, boolean), public.finish_live_class(uuid) to authenticated;
