-- Doubts, class discussions and mentors.
-- A doubt is between one student and the teachers of the subject. A discussion is for the whole batch.
insert into public.permissions (key, description) values
  ('discussions.read', 'Read class discussions and own doubts'),
  ('discussions.write', 'Ask doubts, start discussions and reply'),
  ('discussions.moderate', 'Hide posts in discussions'),
  ('mentoring.assign', 'Choose the mentor of a student'),
  ('mentoring.read', 'View the mentor and shared notes'),
  ('mentoring.write', 'Write notes about students as their mentor');
insert into public.role_permissions (role_key, permission_key, scope) values
  ('administrator', 'discussions.read', 'institute'), ('administrator', 'discussions.write', 'institute'),
  ('administrator', 'discussions.moderate', 'institute'),
  ('teacher', 'discussions.read', 'assigned'), ('teacher', 'discussions.write', 'assigned'),
  ('teacher', 'discussions.moderate', 'assigned'),
  ('student', 'discussions.read', 'own'), ('student', 'discussions.write', 'own'),
  ('administrator', 'mentoring.assign', 'institute'), ('administrator', 'mentoring.read', 'institute'),
  ('teacher', 'mentoring.read', 'assigned'), ('teacher', 'mentoring.write', 'assigned'),
  ('student', 'mentoring.read', 'own'), ('parent', 'mentoring.read', 'linked');

alter table public.notifications drop constraint notifications_kind_check, add constraint notifications_kind_check
  check (kind in ('announcement', 'attendance', 'assignment', 'exam', 'result', 'fee', 'discussion'));
alter table public.notification_preferences drop constraint notification_preferences_kind_check,
  add constraint notification_preferences_kind_check
  check (kind in ('announcement', 'attendance', 'assignment', 'exam', 'result', 'fee', 'discussion'));

create table public.discussion_topics (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  batch_id uuid not null,
  subject_id uuid not null,
  kind text not null check (kind in ('doubt', 'discussion')),
  title text not null check (length(trim(title)) between 1 and 150),
  body text not null check (length(trim(body)) between 1 and 5000),
  storage_path text unique,
  author_id uuid references public.profiles (id) on delete set null,
  -- Classmates cannot read each other's profile, so a post carries the name.
  author_name text not null,
  is_staff_author boolean not null,
  status text not null default 'open' check (status in ('open', 'solved')),
  hidden_at timestamptz,
  hidden_by uuid references public.profiles (id) on delete set null,
  last_reply_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (institute_id, id),
  foreign key (institute_id, batch_id) references public.batches (institute_id, id),
  foreign key (institute_id, subject_id) references public.subjects (institute_id, id)
);
create index on public.discussion_topics (institute_id, last_reply_at desc);
create index on public.discussion_topics (batch_id, subject_id);
create index on public.discussion_topics (author_id);

create table public.discussion_replies (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  topic_id uuid not null,
  body text not null check (length(trim(body)) between 1 and 5000),
  storage_path text unique,
  author_id uuid references public.profiles (id) on delete set null,
  author_name text not null,
  is_staff_author boolean not null,
  hidden_at timestamptz,
  hidden_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (institute_id, topic_id) references public.discussion_topics (institute_id, id)
);
create index on public.discussion_replies (topic_id, created_at);
create index on public.discussion_replies (author_id);

select app.setup_table('discussion_topics', true);
select app.setup_table('discussion_replies', true);

create function app.moderated_topics()
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(t.id), '{}') from public.discussion_topics t
  where t.institute_id = any ((select app.granted('discussions.moderate'))::uuid[])
    or (t.batch_id, t.subject_id) in (select p.batch_id, p.subject_id from app.teaching_pairs('discussions.moderate') p)
$$;
create policy "Read topics" on public.discussion_topics for select to authenticated
  using (institute_id = any ((select app.granted('discussions.read'))::uuid[])
    or (batch_id, subject_id) in (select p.batch_id, p.subject_id from app.teaching_pairs('discussions.read') p)
    or (hidden_at is null and batch_id = any ((select app.family_batches('discussions.read'))::uuid[])
      and (kind = 'discussion' or author_id = (select auth.uid()))));
create policy "Read replies" on public.discussion_replies for select to authenticated
  using (topic_id in (select t.id from public.discussion_topics t)
    and (hidden_at is null or topic_id = any ((select app.moderated_topics())::uuid[])));
grant select on public.discussion_topics, public.discussion_replies to authenticated;

-- How the user may write in a batch and subject: 'staff', 'student' or null.
create function app.discussion_role(p_institute uuid, p_batch uuid, p_subject uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case
    when app.has(p_institute, 'discussions.write') or app.teaches(p_batch, p_subject, 'discussions.write') then 'staff'
    when exists (select 1 from public.enrollments e where e.batch_id = p_batch and e.status = 'active'
      and e.student_id = any (app.family_students('discussions.write'))) then 'student' end
$$;
create function app.my_name()
returns text language sql stable security definer set search_path = '' as $$
  select coalesce(nullif(trim(full_name), ''), 'Unknown') from public.profiles where id = auth.uid()
$$;
create function app.check_discussion_file(p_institute uuid, p_path text)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if p_path is not null and (p_path not like p_institute || '/' || auth.uid() || '/%'
      or not exists (select 1 from storage.objects where bucket_id = 'discussions' and name = p_path)) then
    perform app.fail('invalid_input', 'The file was not uploaded');
  end if;
end $$;

create function public.start_topic(p_batch_id uuid, p_subject_id uuid, p_kind text, p_title text, p_body text,
  p_storage_path text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_institute uuid;
  v_role text;
  v_id uuid;
begin
  select b.institute_id into v_institute from public.batches b
    join public.course_subjects cs on cs.course_id = b.course_id and cs.subject_id = p_subject_id where b.id = p_batch_id;
  v_role := app.discussion_role(v_institute, p_batch_id, p_subject_id);
  if v_role is null then
    perform app.fail('not_permitted', 'Choose one of your own batches');
  end if;
  if p_kind = 'doubt' and v_role = 'staff' then
    perform app.fail('invalid_input', 'Students ask doubts. Start a discussion instead.');
  end if;
  if (select count(*) from public.discussion_topics where author_id = auth.uid() and created_at > now() - interval '1 day') >= 20 then
    perform app.fail('limit_exceeded', 'You can start 20 topics a day');
  end if;
  perform app.check_discussion_file(v_institute, p_storage_path);
  insert into public.discussion_topics
      (institute_id, batch_id, subject_id, kind, title, body, storage_path, author_id, author_name, is_staff_author)
    values (v_institute, p_batch_id, p_subject_id, p_kind, trim(p_title), trim(p_body), p_storage_path, auth.uid(),
      app.my_name(), v_role = 'staff') returning id into v_id;
  if p_kind = 'doubt' then
    perform app.notify(v_institute, array(select s.user_id from public.teacher_assignments t
        join public.staff_profiles s on s.id = t.staff_id and s.employment_status = 'active'
        where t.batch_id = p_batch_id and t.subject_id = p_subject_id
          and app.today(v_institute) between t.starts_on and coalesce(t.ends_on, 'infinity')),
      'discussion', 'New doubt: ' || trim(p_title), app.my_name(), '/discussions/' || v_id, 'topic:' || v_id);
  elsif v_role = 'staff' then
    perform app.notify(v_institute, array(select s.user_id from public.enrollments e join public.students s on s.id = e.student_id
        where e.batch_id = p_batch_id and e.status = 'active' and s.user_id is not null),
      'discussion', 'New discussion: ' || trim(p_title), app.my_name(), '/discussions/' || v_id, 'topic:' || v_id);
  end if;
  return v_id;
exception when check_violation or not_null_violation then
  perform app.fail('invalid_input', 'Enter a title and a text');
end $$;

create function public.reply_to_topic(p_topic_id uuid, p_body text, p_storage_path text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v public.discussion_topics;
  v_role text;
  v_id uuid;
begin
  select * into v from public.discussion_topics where id = p_topic_id for update;
  v_role := app.discussion_role(v.institute_id, v.batch_id, v.subject_id);
  if v_role is null or (v_role = 'student' and (v.hidden_at is not null
      or (v.kind = 'doubt' and v.author_id is distinct from auth.uid()))) then
    perform app.fail('not_found');
  end if;
  if (select count(*) from public.discussion_replies where author_id = auth.uid() and created_at > now() - interval '1 hour') >= 60 then
    perform app.fail('limit_exceeded', 'You can write 60 replies an hour');
  end if;
  perform app.check_discussion_file(v.institute_id, p_storage_path);
  insert into public.discussion_replies (institute_id, topic_id, body, storage_path, author_id, author_name, is_staff_author)
    values (v.institute_id, v.id, trim(p_body), p_storage_path, auth.uid(), app.my_name(), v_role = 'staff') returning id into v_id;
  -- A student who writes again in a solved doubt still needs help.
  update public.discussion_topics set last_reply_at = now(),
    status = case when kind = 'doubt' and v_role = 'student' then 'open' else status end where id = v.id;
  perform app.notify(v.institute_id, array_remove(array[v.author_id], auth.uid()) || case when v.kind = 'doubt' and v_role = 'student'
      then array(select distinct r.author_id from public.discussion_replies r where r.topic_id = v.id and r.is_staff_author)
      else '{}' end,
    'discussion', 'Reply: ' || v.title, app.my_name(), '/discussions/' || v.id, 'reply:' || v_id);
exception when check_violation or not_null_violation then
  perform app.fail('invalid_input', 'Write a reply');
end $$;

create function public.set_topic_solved(p_topic_id uuid, p_is_solved boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.discussion_topics;
begin
  select * into v from public.discussion_topics where id = p_topic_id for update;
  if not found or not coalesce(app.discussion_role(v.institute_id, v.batch_id, v.subject_id) = 'staff'
      or (v.author_id = auth.uid() and v.hidden_at is null
        and app.discussion_role(v.institute_id, v.batch_id, v.subject_id) = 'student'), false) then
    perform app.fail('not_found');
  end if;
  update public.discussion_topics set status = case when p_is_solved then 'solved' else 'open' end where id = v.id;
end $$;

-- Hides or shows a topic, or one reply of it. Nothing is deleted, so a report can be checked later.
create function public.hide_post(p_topic_id uuid, p_reply_id uuid, p_is_hidden boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce(p_topic_id = any (app.moderated_topics()), false) then
    perform app.fail('not_found');
  end if;
  if p_reply_id is null then
    update public.discussion_topics set hidden_at = case when p_is_hidden then now() end,
      hidden_by = case when p_is_hidden then auth.uid() end where id = p_topic_id;
  else
    update public.discussion_replies set hidden_at = case when p_is_hidden then now() end,
      hidden_by = case when p_is_hidden then auth.uid() end where id = p_reply_id and topic_id = p_topic_id;
    if not found then
      perform app.fail('not_found');
    end if;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Mentors
-- ---------------------------------------------------------------------------

create table public.student_mentors (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  student_id uuid not null,
  staff_id uuid not null,
  mentor_name text not null,
  starts_on date not null,
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  unique (institute_id, id),
  foreign key (institute_id, student_id) references public.students (institute_id, id),
  foreign key (institute_id, staff_id) references public.staff_profiles (institute_id, id)
);
create unique index one_mentor on public.student_mentors (student_id) where ended_at is null;
create index on public.student_mentors (staff_id) where ended_at is null;

create table public.mentor_notes (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  student_id uuid not null,
  met_on date not null,
  body text not null check (length(trim(body)) between 1 and 5000),
  -- Shared notes are visible to the student and the parents.
  is_shared boolean not null default false,
  author_id uuid references public.profiles (id) on delete set null,
  author_name text not null,
  created_at timestamptz not null default now(),
  foreign key (institute_id, student_id) references public.students (institute_id, id)
);
create index on public.mentor_notes (student_id, met_on desc);
create index on public.mentor_notes (author_id);

select app.setup_table('student_mentors', true);
select app.setup_table('mentor_notes', true);

-- Students whose mentor is the user now.
create function app.mentees(p_permission text)
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(m.student_id), '{}') from public.student_mentors m
  join public.staff_profiles s on s.id = m.staff_id and s.employment_status = 'active'
  where m.ended_at is null and s.user_id = (select auth.uid())
    and m.institute_id = any ((select app.granted(p_permission, 'assigned'))::uuid[])
$$;
create policy "Read mentors" on public.student_mentors for select to authenticated
  using (institute_id = any ((select app.granted('mentoring.read'))::uuid[])
    or student_id = any ((select app.mentees('mentoring.read'))::uuid[])
    or (ended_at is null and student_id = any ((select app.family_students('mentoring.read'))::uuid[])));
create policy "Read mentor notes" on public.mentor_notes for select to authenticated
  using (institute_id = any ((select app.granted('mentoring.read'))::uuid[])
    or student_id = any ((select app.mentees('mentoring.read'))::uuid[])
    or (is_shared and student_id = any ((select app.family_students('mentoring.read'))::uuid[])));
grant select on public.student_mentors, public.mentor_notes to authenticated;
-- A mentor may teach none of the student's batches, and still needs the name.
create policy "Mentors read their students" on public.students for select to authenticated
  using (id = any ((select app.mentees('mentoring.read'))::uuid[]));

-- Gives a student a mentor, or none when the staff member is left out.
create function public.set_mentor(p_student_id uuid, p_staff_id uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  s public.students;
  v_staff record;
begin
  select * into s from public.students where id = p_student_id for update;
  if not found or not app.has(s.institute_id, 'mentoring.assign') then
    perform app.fail('not_found');
  end if;
  if p_staff_id is not null then
    select f.id, f.user_id, coalesce(nullif(p.full_name, ''), p.email) as name into v_staff
      from public.staff_profiles f join public.profiles p on p.id = f.user_id
      join public.institute_memberships m on m.user_id = f.user_id and m.institute_id = f.institute_id and m.status = 'active'
      join public.membership_roles r on r.membership_id = m.id and r.role_key = 'teacher'
      where f.id = p_staff_id and f.institute_id = s.institute_id and f.employment_status = 'active';
    if not found then
      perform app.fail('invalid_input', 'Choose an active teacher');
    end if;
  end if;
  if exists (select 1 from public.student_mentors where student_id = s.id and staff_id = p_staff_id and ended_at is null) then
    return;
  end if;
  update public.student_mentors set ended_at = now() where student_id = s.id and ended_at is null;
  if p_staff_id is not null then
    insert into public.student_mentors (institute_id, student_id, staff_id, mentor_name, starts_on)
      values (s.institute_id, s.id, v_staff.id, v_staff.name, app.today(s.institute_id));
    perform app.notify(s.institute_id, array[v_staff.user_id], 'discussion', 'You are now a mentor', s.full_name,
      '/mentoring', 'mentor:' || s.id || ':' || extract(epoch from clock_timestamp()));
  end if;
end $$;

create function public.add_mentor_note(p_student_id uuid, p_met_on date, p_body text, p_is_shared boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_institute uuid;
  v_id uuid;
begin
  if not coalesce(p_student_id = any (app.mentees('mentoring.write')), false) then
    perform app.fail('not_found');
  end if;
  select institute_id into v_institute from public.students where id = p_student_id;
  if p_met_on > app.today(v_institute) then
    perform app.fail('invalid_input', 'The day of the meeting is in the future');
  end if;
  insert into public.mentor_notes (institute_id, student_id, met_on, body, is_shared, author_id, author_name)
    values (v_institute, p_student_id, p_met_on, trim(p_body), coalesce(p_is_shared, false), auth.uid(), app.my_name())
    returning id into v_id;
  if p_is_shared then
    perform app.notify(v_institute, app.family_accounts(array(select id from public.enrollments where student_id = p_student_id)),
      'discussion', 'Note from the mentor', app.my_name(), '/mentoring', 'mentor-note:' || v_id);
  end if;
exception when check_violation or not_null_violation then
  perform app.fail('invalid_input', 'Enter the day and a note');
end $$;

revoke execute on function app.moderated_topics(), app.discussion_role(uuid, uuid, uuid), app.my_name(),
  app.check_discussion_file(uuid, text), app.mentees(text),
  public.start_topic(uuid, uuid, text, text, text, text), public.reply_to_topic(uuid, text, text),
  public.set_topic_solved(uuid, boolean), public.hide_post(uuid, uuid, boolean), public.set_mentor(uuid, uuid),
  public.add_mentor_note(uuid, date, text, boolean) from public, anon;
grant execute on function app.moderated_topics(), app.mentees(text),
  public.start_topic(uuid, uuid, text, text, text, text), public.reply_to_topic(uuid, text, text),
  public.set_topic_solved(uuid, boolean), public.hide_post(uuid, uuid, boolean), public.set_mentor(uuid, uuid),
  public.add_mentor_note(uuid, date, text, boolean) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('discussions', 'discussions', false, 10485760, array['application/pdf', 'image/png', 'image/jpeg', 'image/webp']);
create policy "Read discussion files" on storage.objects for select to authenticated
  using (bucket_id = 'discussions' and (
    exists (select 1 from public.discussion_topics t where t.storage_path = name)
    or exists (select 1 from public.discussion_replies r where r.storage_path = name)));
create policy "Upload discussion files" on storage.objects for insert to authenticated
  with check (bucket_id = 'discussions' and app.path_uuid(name, 2) = (select auth.uid())
    and app.path_uuid(name, 1) = any ((select app.granted('discussions.write') || app.granted('discussions.write', 'assigned')
      || app.granted('discussions.write', 'own'))::uuid[]));
