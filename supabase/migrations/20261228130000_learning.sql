-- Milestone 7: learning content, assignments, submissions, evaluation and progress.

-- Course and subject pairs the user teaches in at least one batch.
create function app.teaching_course_subjects(p_permission text)
returns table (course_id uuid, subject_id uuid)
language sql stable security definer set search_path = '' as $$
  select distinct b.course_id, t.subject_id from app.teaching() t join public.batches b on b.id = t.batch_id
  where t.institute_id = any ((select app.granted(p_permission, 'assigned'))::uuid[])
$$;
create function app.family_batches(p_permission text)
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct e.batch_id), '{}') from public.enrollments e
  where e.student_id = any ((select app.family_students(p_permission))::uuid[]) and e.status <> 'withdrawn'
$$;

create table public.learning_modules (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  course_id uuid not null,
  subject_id uuid not null,
  title text not null check (length(trim(title)) between 1 and 150),
  position integer not null default 1 check (position between 1 and 1000),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (institute_id, id),
  unique (id, course_id),
  foreign key (institute_id, course_id) references public.courses (institute_id, id),
  foreign key (course_id, subject_id) references public.course_subjects (course_id, subject_id)
);
create index on public.learning_modules (institute_id, course_id, subject_id);

create table public.module_batches (
  institute_id uuid not null,
  module_id uuid not null,
  batch_id uuid not null,
  course_id uuid not null,
  published_at timestamptz not null default now(),
  primary key (module_id, batch_id),
  foreign key (institute_id, module_id) references public.learning_modules (institute_id, id),
  foreign key (module_id, course_id) references public.learning_modules (id, course_id),
  foreign key (institute_id, batch_id) references public.batches (institute_id, id),
  foreign key (batch_id, course_id) references public.batches (id, course_id)
);
create index on public.module_batches (batch_id);
create trigger fill_course before insert or update on public.module_batches
  for each row execute function app.fill_batch_course();

create table public.lessons (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  module_id uuid not null,
  title text not null check (length(trim(title)) between 1 and 150),
  body text check (length(body) <= 50000),
  position integer not null default 1 check (position between 1 and 1000),
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (institute_id, id),
  foreign key (institute_id, module_id) references public.learning_modules (institute_id, id)
);
create index on public.lessons (module_id);

create table public.learning_resources (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  lesson_id uuid not null,
  kind text not null check (kind in ('file', 'video', 'link')),
  title text not null check (length(trim(title)) between 1 and 150),
  storage_path text unique,
  url text check (url ~ '^https://[^\s]+$' and length(url) <= 1000),
  created_at timestamptz not null default now(),
  unique (institute_id, id),
  foreign key (institute_id, lesson_id) references public.lessons (institute_id, id),
  check ((kind = 'file') = (storage_path is not null) and (kind <> 'file') = (url is not null)),
  -- A resource can point only at its own lesson's folder.
  check (storage_path like institute_id || '/' || lesson_id || '/%')
);
create index on public.learning_resources (lesson_id);

create table public.learning_progress (
  institute_id uuid not null,
  lesson_id uuid not null,
  enrollment_id uuid not null,
  completed_at timestamptz not null default now(),
  primary key (lesson_id, enrollment_id),
  foreign key (institute_id, lesson_id) references public.lessons (institute_id, id),
  foreign key (institute_id, enrollment_id) references public.enrollments (institute_id, id)
);
create index on public.learning_progress (enrollment_id);

create function app.staff_modules(p_permission text)
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(m.id), '{}') from public.learning_modules m
  where m.institute_id = any ((select app.granted(p_permission))::uuid[])
    or (m.course_id, m.subject_id) in (select course_id, subject_id from app.teaching_course_subjects(p_permission))
$$;
create function app.family_modules(p_permission text)
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct mb.module_id), '{}') from public.module_batches mb
  join public.learning_modules m on m.id = mb.module_id and m.archived_at is null
  where mb.batch_id = any ((select app.family_batches(p_permission))::uuid[])
$$;
-- Lets policies on children ask about a parent without recursion.
create function app.staff_lessons(p_permission text)
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(l.id), '{}') from public.lessons l where l.module_id = any ((select app.staff_modules(p_permission))::uuid[])
$$;

select app.setup_table('learning_modules', true);
select app.setup_table('module_batches', true);
select app.setup_table('lessons');
select app.setup_table('learning_resources', true);
select app.setup_table('learning_progress');

create policy "Read modules" on public.learning_modules for select to authenticated
  using (institute_id = any ((select app.granted('content.read'))::uuid[])
    or (course_id, subject_id) in (select p.course_id, p.subject_id from app.teaching_course_subjects('content.read') p)
    or id = any ((select app.family_modules('content.read'))::uuid[]));
create policy "Write modules" on public.learning_modules for insert to authenticated
  with check (institute_id = any ((select app.granted('content.manage', 'assigned'))::uuid[])
    and (course_id, subject_id) in (select p.course_id, p.subject_id from app.teaching_course_subjects('content.manage') p));
create policy "Edit modules" on public.learning_modules for update to authenticated
  using ((course_id, subject_id) in (select p.course_id, p.subject_id from app.teaching_course_subjects('content.manage') p))
  with check ((course_id, subject_id) in (select p.course_id, p.subject_id from app.teaching_course_subjects('content.manage') p));
grant select, insert (institute_id, course_id, subject_id, title, position), update (title, position, archived_at)
  on public.learning_modules to authenticated;

create policy "Read module batches" on public.module_batches for select to authenticated
  using (module_id = any ((select app.staff_modules('content.read'))::uuid[])
    or batch_id = any ((select app.family_batches('content.read'))::uuid[]));
create policy "Publish modules" on public.module_batches for insert to authenticated
  with check (module_id = any ((select app.staff_modules('content.manage'))::uuid[])
    and app.teaches(batch_id, (select m.subject_id from public.learning_modules m where m.id = module_id), 'content.manage'));
create policy "Withdraw modules" on public.module_batches for delete to authenticated
  using (module_id = any ((select app.staff_modules('content.manage'))::uuid[])
    and app.teaches(batch_id, (select m.subject_id from public.learning_modules m where m.id = module_id), 'content.manage'));
grant select, delete, insert (institute_id, module_id, batch_id) on public.module_batches to authenticated;

create policy "Read lessons" on public.lessons for select to authenticated
  using (module_id = any ((select app.staff_modules('content.read'))::uuid[])
    or (status = 'published' and module_id = any ((select app.family_modules('content.read'))::uuid[])));
create policy "Write lessons" on public.lessons for insert to authenticated
  with check (module_id = any ((select app.staff_modules('content.manage'))::uuid[]));
create policy "Edit lessons" on public.lessons for update to authenticated
  using (module_id = any ((select app.staff_modules('content.manage'))::uuid[]))
  with check (module_id = any ((select app.staff_modules('content.manage'))::uuid[]));
grant select, insert (institute_id, module_id, title, body, position, status), update (title, body, position, status)
  on public.lessons to authenticated;

create policy "Read resources" on public.learning_resources for select to authenticated
  using (lesson_id in (select l.id from public.lessons l));
create policy "Write resources" on public.learning_resources for insert to authenticated
  with check (lesson_id = any ((select app.staff_lessons('content.manage'))::uuid[]));
create policy "Remove resources" on public.learning_resources for delete to authenticated
  using (lesson_id = any ((select app.staff_lessons('content.manage'))::uuid[]));
grant select, delete, insert (institute_id, lesson_id, kind, title, storage_path, url)
  on public.learning_resources to authenticated;

create policy "Read progress" on public.learning_progress for select to authenticated
  using (enrollment_id = any ((select app.family_enrollments('progress.read'))::uuid[])
    or lesson_id = any ((select app.staff_lessons('progress.read'))::uuid[])
      and enrollment_id = any ((select app.scope_enrollments('progress.read'))::uuid[])
    or institute_id = any ((select app.granted('progress.read'))::uuid[]));
grant select on public.learning_progress to authenticated;

create function public.set_lesson_done(p_lesson_id uuid, p_is_done boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v record;
begin
  select l.institute_id, e.id as enrollment_id into v
  from public.lessons l
  join public.module_batches mb on mb.module_id = l.module_id
  join public.enrollments e on e.batch_id = mb.batch_id and e.status = 'active'
  join public.students s on s.id = e.student_id and s.user_id = auth.uid()
  where l.id = p_lesson_id and l.status = 'published'
    and l.module_id = any ((select app.family_modules('content.read'))::uuid[]) limit 1;
  if not found then
    perform app.fail('not_found');
  end if;
  if p_is_done then
    insert into public.learning_progress (institute_id, lesson_id, enrollment_id)
      values (v.institute_id, p_lesson_id, v.enrollment_id) on conflict do nothing;
  else
    delete from public.learning_progress where lesson_id = p_lesson_id and enrollment_id = v.enrollment_id;
  end if;
end $$;

-- Completed and available lessons for each student and subject of a batch.
create function public.batch_progress(p_batch_id uuid)
returns table (enrollment_id uuid, student_name text, subject_id uuid, subject_name text, completed int, lessons int)
language sql stable security definer set search_path = '' as $$
  select e.id, st.full_name, s.id, s.name, count(p.lesson_id)::int, count(l.id)::int
  from public.module_batches mb
  join public.learning_modules m on m.id = mb.module_id and m.archived_at is null
  join public.subjects s on s.id = m.subject_id
  join public.lessons l on l.module_id = m.id and l.status = 'published'
  join public.enrollments e on e.batch_id = mb.batch_id and e.status = 'active'
  join public.students st on st.id = e.student_id
  left join public.learning_progress p on p.lesson_id = l.id and p.enrollment_id = e.id
  where mb.batch_id = p_batch_id
    and (app.has(mb.institute_id, 'progress.read') or app.teaches(mb.batch_id, m.subject_id, 'progress.read')
      or e.id = any ((select app.family_enrollments('progress.read'))::uuid[]))
  group by e.id, st.full_name, s.id, s.name order by st.full_name, s.name
$$;

-- ---------------------------------------------------------------------------
-- Assignments
-- ---------------------------------------------------------------------------

create table public.assignments (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  batch_id uuid not null,
  course_id uuid not null,
  subject_id uuid not null,
  title text not null check (length(trim(title)) between 1 and 150),
  instructions text check (length(instructions) <= 20000),
  due_at timestamptz not null,
  max_marks numeric(6, 2) not null check (max_marks > 0),
  allow_late boolean not null default false,
  published_at timestamptz,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (institute_id, id),
  foreign key (institute_id, batch_id) references public.batches (institute_id, id),
  foreign key (batch_id, course_id) references public.batches (id, course_id),
  foreign key (course_id, subject_id) references public.course_subjects (course_id, subject_id)
);
create index on public.assignments (institute_id, batch_id, subject_id);
create trigger fill_course before insert or update on public.assignments
  for each row execute function app.fill_batch_course();

create table public.assignment_submissions (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  assignment_id uuid not null,
  enrollment_id uuid not null,
  attempt_no integer not null,
  body text check (length(body) <= 20000),
  storage_path text unique,
  file_name text check (length(file_name) <= 200),
  submitted_at timestamptz not null default now(),
  is_late boolean not null,
  unique (institute_id, id),
  unique (assignment_id, enrollment_id, attempt_no),
  foreign key (institute_id, assignment_id) references public.assignments (institute_id, id),
  foreign key (institute_id, enrollment_id) references public.enrollments (institute_id, id),
  check (body is not null or storage_path is not null),
  check (storage_path like institute_id || '/' || assignment_id || '/' || enrollment_id || '/%')
);
create index on public.assignment_submissions (enrollment_id);

create table public.assignment_evaluations (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  submission_id uuid not null unique,
  marks numeric(6, 2) not null check (marks >= 0),
  feedback text check (length(feedback) <= 5000),
  evaluated_by uuid references public.profiles (id) on delete set null,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (institute_id, submission_id) references public.assignment_submissions (institute_id, id)
);

create function app.lock_used_assignment() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (new.max_marks <> old.max_marks or new.batch_id <> old.batch_id or new.subject_id <> old.subject_id
      or (old.published_at is not null and new.published_at is null))
    and exists (select 1 from public.assignment_submissions where assignment_id = old.id) then
    perform app.fail('invalid_state', 'Students have submitted work, so marks, batch and publication are fixed');
  end if;
  return new;
end $$;
create trigger lock_used before update on public.assignments
  for each row execute function app.lock_used_assignment();

-- The student's own active enrollment that may hand in work now.
create function app.submitting_enrollment(p_assignment uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select e.id from public.assignments a
  join public.enrollments e on e.batch_id = a.batch_id and e.status = 'active'
  where a.id = p_assignment and a.published_at is not null
    and e.student_id in (select s.id from public.students s where s.user_id = (select auth.uid()))
    and e.student_id = any ((select app.family_students('submissions.create'))::uuid[]) limit 1
$$;

create function public.submit_assignment(p_assignment_id uuid, p_body text, p_storage_path text, p_file_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v public.assignments;
  v_enrollment uuid := app.submitting_enrollment(p_assignment_id);
  v_id uuid;
  v_attempt int;
begin
  if v_enrollment is null then
    perform app.fail('not_found');
  end if;
  select * into v from public.assignments where id = p_assignment_id;
  if now() > v.due_at and not v.allow_late then
    perform app.fail('window_closed', 'The due date has passed');
  end if;
  -- Serializes two submissions of one student.
  perform 1 from public.enrollments where id = v_enrollment for update;
  if exists (select 1 from public.assignment_submissions s join public.assignment_evaluations x on x.submission_id = s.id
             where s.assignment_id = v.id and s.enrollment_id = v_enrollment) then
    perform app.fail('invalid_state', 'Your work is already marked');
  end if;
  if p_storage_path is not null and not exists (select 1 from storage.objects
      where bucket_id = 'submissions' and name = p_storage_path) then
    perform app.fail('invalid_input', 'The file was not uploaded');
  end if;
  select coalesce(max(attempt_no), 0) + 1 into v_attempt from public.assignment_submissions
    where assignment_id = v.id and enrollment_id = v_enrollment;
  if v_attempt > 20 then
    perform app.fail('limit_exceeded', 'You have handed in this assignment 20 times');
  end if;
  insert into public.assignment_submissions
      (institute_id, assignment_id, enrollment_id, attempt_no, body, storage_path, file_name, is_late)
    values (v.institute_id, v.id, v_enrollment, v_attempt, nullif(trim(p_body), ''), p_storage_path, p_file_name,
      now() > v.due_at) returning id into v_id;
  return v_id;
exception when check_violation then
  perform app.fail('invalid_input', 'Write an answer or attach a file');
end $$;

create function public.evaluate_submission(p_submission_id uuid, p_marks numeric, p_feedback text, p_publish boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  s public.assignment_submissions;
  a public.assignments;
begin
  select * into s from public.assignment_submissions where id = p_submission_id;
  select * into a from public.assignments where id = s.assignment_id;
  if a.id is null or not (app.has(a.institute_id, 'submissions.evaluate')
      or app.teaches(a.batch_id, a.subject_id, 'submissions.evaluate')) then
    perform app.fail('not_found');
  end if;
  perform 1 from public.enrollments where id = s.enrollment_id for update;
  if exists (select 1 from public.assignment_submissions where assignment_id = s.assignment_id
             and enrollment_id = s.enrollment_id and attempt_no > s.attempt_no) then
    perform app.fail('invalid_state', 'The student handed in a newer version');
  end if;
  if p_marks is null or p_marks < 0 or p_marks > a.max_marks then
    perform app.fail('invalid_input', format('Marks must be between 0 and %s', a.max_marks));
  end if;
  insert into public.assignment_evaluations (institute_id, submission_id, marks, feedback, evaluated_by, published_at)
    values (s.institute_id, s.id, p_marks, nullif(trim(p_feedback), ''), auth.uid(), case when p_publish then now() end)
    on conflict (submission_id) do update set marks = excluded.marks, feedback = excluded.feedback,
      evaluated_by = excluded.evaluated_by,
      published_at = coalesce(public.assignment_evaluations.published_at, excluded.published_at);
end $$;

select app.setup_table('assignments', true);
select app.setup_table('assignment_submissions');
select app.setup_table('assignment_evaluations', true);

create policy "Read assignments" on public.assignments for select to authenticated
  using (institute_id = any ((select app.granted('assignments.read'))::uuid[])
    or (batch_id, subject_id) in (select p.batch_id, p.subject_id from app.teaching_pairs('assignments.read') p)
    or (published_at is not null and batch_id = any ((select app.family_batches('assignments.read'))::uuid[])));
create policy "Write assignments" on public.assignments for insert to authenticated
  with check ((batch_id, subject_id) in (select p.batch_id, p.subject_id from app.teaching_pairs('assignments.manage') p));
create policy "Edit assignments" on public.assignments for update to authenticated
  using ((batch_id, subject_id) in (select p.batch_id, p.subject_id from app.teaching_pairs('assignments.manage') p))
  with check ((batch_id, subject_id) in (select p.batch_id, p.subject_id from app.teaching_pairs('assignments.manage') p));
grant select,
  insert (institute_id, batch_id, subject_id, title, instructions, due_at, max_marks, allow_late, published_at),
  update (title, instructions, due_at, max_marks, allow_late, published_at) on public.assignments to authenticated;

create policy "Read submissions" on public.assignment_submissions for select to authenticated
  using (institute_id = any ((select app.granted('submissions.read'))::uuid[])
    or enrollment_id = any ((select app.family_enrollments('submissions.read'))::uuid[])
    or assignment_id in (select a.id from public.assignments a where (a.batch_id, a.subject_id) in
      (select p.batch_id, p.subject_id from app.teaching_pairs('submissions.read') p)));
create policy "Read evaluations" on public.assignment_evaluations for select to authenticated
  using (institute_id = any ((select app.granted('submissions.read'))::uuid[])
    or exists (select 1 from public.assignment_submissions s where s.id = submission_id
      and ((published_at is not null and s.enrollment_id = any ((select app.family_enrollments('submissions.read'))::uuid[]))
        or s.assignment_id in (select a.id from public.assignments a where (a.batch_id, a.subject_id) in
          (select p.batch_id, p.subject_id from app.teaching_pairs('submissions.read') p)))));
grant select on public.assignment_submissions, public.assignment_evaluations to authenticated;

-- ---------------------------------------------------------------------------
-- Files. Reading follows the row that points at the file.
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('learning', 'learning', false, 26214400, array['application/pdf', 'image/png', 'image/jpeg', 'image/webp',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']),
  ('submissions', 'submissions', false, 10485760, array['application/pdf', 'image/png', 'image/jpeg', 'image/webp',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document']);

create policy "Read learning files" on storage.objects for select to authenticated
  using (bucket_id = 'learning' and exists (select 1 from public.learning_resources r where r.storage_path = name));
create policy "Upload learning files" on storage.objects for insert to authenticated
  with check (bucket_id = 'learning' and exists (select 1 from public.lessons l
    where l.id = app.path_uuid(name, 2) and l.institute_id = app.path_uuid(name, 1)
      and l.id = any ((select app.staff_lessons('content.manage'))::uuid[])));
create policy "Read submission files" on storage.objects for select to authenticated
  using (bucket_id = 'submissions' and exists (select 1 from public.assignment_submissions s where s.storage_path = name));
create policy "Upload submission files" on storage.objects for insert to authenticated
  with check (bucket_id = 'submissions' and app.path_uuid(name, 3) = app.submitting_enrollment(app.path_uuid(name, 2))
    and exists (select 1 from public.assignments a
      where a.id = app.path_uuid(name, 2) and a.institute_id = app.path_uuid(name, 1)));

grant execute on function app.teaching_course_subjects(text), app.family_batches(text), app.staff_modules(text),
  app.family_modules(text), app.staff_lessons(text), app.submitting_enrollment(uuid),
  app.scope_enrollments(text) to authenticated;
grant execute on function public.set_lesson_done(uuid, boolean), public.batch_progress(uuid),
  public.submit_assignment(uuid, text, text, text), public.evaluate_submission(uuid, numeric, text, boolean)
  to authenticated;
