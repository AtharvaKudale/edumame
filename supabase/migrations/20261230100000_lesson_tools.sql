-- Practice questions in lessons, lessons that open on a date, participation by lesson,
-- work returned for correction, and reminders before a due date.

-- ---------------------------------------------------------------------------
-- A lesson can open later. Until then students do not see it.
-- ---------------------------------------------------------------------------

alter table public.lessons add column available_from timestamptz;
grant insert (available_from), update (available_from) on public.lessons to authenticated;

drop policy "Read lessons" on public.lessons;
create policy "Read lessons" on public.lessons for select to authenticated
  using (module_id = any ((select app.staff_modules('content.read'))::uuid[])
    or (status = 'published' and (available_from is null or available_from <= now())
      and module_id = any ((select app.family_modules('content.read'))::uuid[])));

-- The own active enrollment of a student that can open the lesson now.
create function app.studying_enrollment(p_lesson uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select e.id from public.lessons l
  join public.module_batches mb on mb.module_id = l.module_id
  join public.enrollments e on e.batch_id = mb.batch_id and e.status = 'active'
  join public.students s on s.id = e.student_id and s.user_id = (select auth.uid())
  where l.id = p_lesson and l.status = 'published' and (l.available_from is null or l.available_from <= now())
    and l.module_id = any ((select app.family_modules('content.read'))::uuid[])
  order by e.enrolled_on desc, e.id limit 1
$$;

create or replace function public.set_lesson_done(p_lesson_id uuid, p_is_done boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v_enrollment uuid := app.studying_enrollment(p_lesson_id);
begin
  if v_enrollment is null then
    perform app.fail('not_found');
  end if;
  if p_is_done then
    insert into public.learning_progress (institute_id, lesson_id, enrollment_id)
      select l.institute_id, l.id, v_enrollment from public.lessons l where l.id = p_lesson_id on conflict do nothing;
  else
    delete from public.learning_progress where lesson_id = p_lesson_id and enrollment_id = v_enrollment;
  end if;
end $$;

-- As before, without lessons that are not open yet.
create or replace function public.batch_progress(p_batch_id uuid)
returns table (enrollment_id uuid, student_name text, subject_id uuid, subject_name text, completed int, lessons int)
language sql stable security definer set search_path = '' as $$
  select e.id, st.full_name, s.id, s.name, count(p.lesson_id)::int, count(l.id)::int
  from public.module_batches mb
  join public.learning_modules m on m.id = mb.module_id and m.archived_at is null
  join public.subjects s on s.id = m.subject_id
  join public.lessons l on l.module_id = m.id and l.status = 'published'
    and (l.available_from is null or l.available_from <= now())
  join public.enrollments e on e.batch_id = mb.batch_id and e.status = 'active'
  join public.students st on st.id = e.student_id
  left join public.learning_progress p on p.lesson_id = l.id and p.enrollment_id = e.id
  where mb.batch_id = p_batch_id
    and (app.has(mb.institute_id, 'progress.read') or app.teaches(mb.batch_id, m.subject_id, 'progress.read')
      or e.id = any ((select app.family_enrollments('progress.read'))::uuid[]))
  group by e.id, st.full_name, s.id, s.name order by st.full_name, s.name
$$;

-- ---------------------------------------------------------------------------
-- Practice questions. They help a student to check themselves and never count as marks.
-- ---------------------------------------------------------------------------

create table public.lesson_questions (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  lesson_id uuid not null,
  position integer not null default 1 check (position between 1 and 1000),
  prompt text not null check (length(trim(prompt)) between 1 and 2000),
  options text[] not null check (array_ndims(options) = 1 and cardinality(options) between 2 and 8
    and array_position(options, null) is null and length(array_to_string(options, '')) <= 4000),
  is_multiple boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (institute_id, id),
  foreign key (institute_id, lesson_id) references public.lessons (institute_id, id)
);
create index on public.lesson_questions (lesson_id);

-- Apart from the question, so that no request of a student returns the answer before they have tried.
create table public.lesson_question_keys (
  institute_id uuid not null,
  question_id uuid primary key,
  -- Places in the list of options, from 1.
  correct integer[] not null check (cardinality(correct) between 1 and 8),
  explanation text check (length(explanation) <= 2000),
  foreign key (institute_id, question_id) references public.lesson_questions (institute_id, id) on delete cascade
);

create table public.lesson_quiz_results (
  institute_id uuid not null,
  lesson_id uuid not null,
  enrollment_id uuid not null,
  attempts integer not null default 1 check (attempts > 0),
  best_percent numeric(5, 2) not null check (best_percent between 0 and 100),
  last_percent numeric(5, 2) not null check (last_percent between 0 and 100),
  last_at timestamptz not null default now(),
  primary key (lesson_id, enrollment_id),
  foreign key (institute_id, lesson_id) references public.lessons (institute_id, id),
  foreign key (institute_id, enrollment_id) references public.enrollments (institute_id, id)
);
create index on public.lesson_quiz_results (enrollment_id);

select app.setup_table('lesson_questions', true);
select app.setup_table('lesson_question_keys');
select app.setup_table('lesson_quiz_results');

create policy "Read practice questions" on public.lesson_questions for select to authenticated
  using (lesson_id in (select l.id from public.lessons l));
create policy "Remove practice questions" on public.lesson_questions for delete to authenticated
  using (lesson_id = any ((select app.staff_lessons('content.manage'))::uuid[]));
create policy "Read practice keys" on public.lesson_question_keys for select to authenticated
  using (question_id in (select q.id from public.lesson_questions q
    where q.lesson_id = any ((select app.staff_lessons('content.read'))::uuid[])));
create policy "Read practice results" on public.lesson_quiz_results for select to authenticated
  using (enrollment_id = any ((select app.family_enrollments('progress.read'))::uuid[])
    or lesson_id = any ((select app.staff_lessons('progress.read'))::uuid[])
      and enrollment_id = any ((select app.scope_enrollments('progress.read'))::uuid[])
    or institute_id = any ((select app.granted('progress.read'))::uuid[]));
grant select, delete on public.lesson_questions to authenticated;
grant select on public.lesson_question_keys, public.lesson_quiz_results to authenticated;

-- Adds a question, or changes the one with p_id.
create function public.save_lesson_question(p_id uuid, p_lesson_id uuid, p_position int, p_prompt text, p_options text[],
  p_correct int[], p_explanation text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_institute uuid;
  v_id uuid;
  v_correct int[] := array(select distinct c from unnest(p_correct) c where c is not null order by c);
begin
  select l.institute_id into v_institute from public.lessons l
    where l.id = p_lesson_id and l.id = any ((select app.staff_lessons('content.manage'))::uuid[]);
  if v_institute is null then
    perform app.fail('not_found');
  end if;
  if v_correct = '{}' or v_correct[1] < 1 or v_correct[cardinality(v_correct)] > coalesce(cardinality(p_options), 0) then
    perform app.fail('invalid_input', 'Mark at least one option as correct');
  end if;
  if p_id is null then
    if (select count(*) from public.lesson_questions where lesson_id = p_lesson_id) >= 50 then
      perform app.fail('limit_exceeded', 'A lesson can have 50 practice questions');
    end if;
    insert into public.lesson_questions (institute_id, lesson_id, position, prompt, options, is_multiple)
      values (v_institute, p_lesson_id, p_position, trim(p_prompt), p_options, cardinality(v_correct) > 1) returning id into v_id;
  else
    update public.lesson_questions set position = p_position, prompt = trim(p_prompt), options = p_options,
      is_multiple = cardinality(v_correct) > 1 where id = p_id and lesson_id = p_lesson_id returning id into v_id;
    if v_id is null then
      perform app.fail('not_found');
    end if;
  end if;
  insert into public.lesson_question_keys (institute_id, question_id, correct, explanation)
    values (v_institute, v_id, v_correct, nullif(trim(p_explanation), ''))
    on conflict (question_id) do update set correct = excluded.correct, explanation = excluded.explanation;
  return v_id;
exception when check_violation or not_null_violation then
  perform app.fail('invalid_input', 'Write a question and between 2 and 8 options');
end $$;

-- Checks the answers, such as {"question id": [1, 3]}, and returns the key. A question without an answer is wrong.
create function public.check_lesson_quiz(p_lesson_id uuid, p_answers jsonb)
returns table (question_id uuid, is_correct boolean, correct integer[], explanation text)
language plpgsql security definer set search_path = '' as $$
declare
  v_enrollment uuid := app.studying_enrollment(p_lesson_id);
  v_percent numeric;
begin
  if v_enrollment is null then
    perform app.fail('not_found');
  end if;
  if jsonb_typeof(p_answers) is distinct from 'object' or p_answers = '{}' then
    perform app.fail('invalid_input', 'Answer at least one question');
  end if;
  return query
    select q.id, coalesce(array(select distinct a.value::int from jsonb_array_elements_text(
        case jsonb_typeof(p_answers -> q.id::text) when 'array' then p_answers -> q.id::text else '[]' end) a
        order by 1) = k.correct, false), k.correct, k.explanation
    from public.lesson_questions q join public.lesson_question_keys k on k.question_id = q.id
    where q.lesson_id = p_lesson_id order by q.position, q.created_at, q.id;
  if not found then
    perform app.fail('invalid_state', 'This lesson has no practice questions');
  end if;
  select round(100 * avg((array(select distinct a.value::int from jsonb_array_elements_text(
      case jsonb_typeof(p_answers -> q.id::text) when 'array' then p_answers -> q.id::text else '[]' end) a
      order by 1) = k.correct)::int), 2) into v_percent
    from public.lesson_questions q join public.lesson_question_keys k on k.question_id = q.id where q.lesson_id = p_lesson_id;
  insert into public.lesson_quiz_results as r (institute_id, lesson_id, enrollment_id, best_percent, last_percent)
    select l.institute_id, l.id, v_enrollment, v_percent, v_percent from public.lessons l where l.id = p_lesson_id
    on conflict (lesson_id, enrollment_id) do update set attempts = r.attempts + 1, last_percent = excluded.last_percent,
      best_percent = greatest(r.best_percent, excluded.best_percent), last_at = now();
exception when invalid_text_representation or numeric_value_out_of_range then
  perform app.fail('invalid_input');
end $$;

-- Every student who can open the lesson, for the teachers of the subject and administrators.
create function public.lesson_participation(p_lesson_id uuid)
returns table (enrollment_id uuid, student_name text, batch_name text, completed_at timestamptz, quiz_attempts int,
  quiz_best numeric)
language sql stable security definer set search_path = '' as $$
  select e.id, st.full_name, c.name || ' ' || b.name, p.completed_at, coalesce(r.attempts, 0), r.best_percent
  from public.lessons l
  join public.learning_modules m on m.id = l.module_id
  join public.module_batches mb on mb.module_id = m.id
  join public.batches b on b.id = mb.batch_id join public.courses c on c.id = b.course_id
  join public.enrollments e on e.batch_id = b.id and e.status = 'active'
  join public.students st on st.id = e.student_id
  left join public.learning_progress p on p.lesson_id = l.id and p.enrollment_id = e.id
  left join public.lesson_quiz_results r on r.lesson_id = l.id and r.enrollment_id = e.id
  where l.id = p_lesson_id
    and (app.has(l.institute_id, 'progress.read') or app.teaches(mb.batch_id, m.subject_id, 'progress.read'))
  order by 3, 2, 1
$$;

-- ---------------------------------------------------------------------------
-- Notices about new lessons
-- ---------------------------------------------------------------------------

-- Lessons that a batch already knows about. Only the job uses it.
create table app.lesson_notices (
  lesson_id uuid not null references public.lessons (id) on delete cascade,
  batch_id uuid not null references public.batches (id) on delete cascade,
  primary key (lesson_id, batch_id)
);
create index on app.lesson_notices (batch_id);
-- Lessons from before this migration are not news.
insert into app.lesson_notices (lesson_id, batch_id)
  select l.id, mb.batch_id from public.lessons l join public.module_batches mb on mb.module_id = l.module_id
  where l.status = 'published';

-- One notice for all new lessons of a module, to the students only, because parents have no access to lessons.
create function app.notify_new_lessons()
returns void language plpgsql security definer set search_path = '' as $$
declare v record;
begin
  for v in
    with fresh as (
      insert into app.lesson_notices (lesson_id, batch_id)
      select l.id, mb.batch_id from public.lessons l
      join public.learning_modules m on m.id = l.module_id and m.archived_at is null
      join public.module_batches mb on mb.module_id = m.id
      where l.status = 'published' and (l.available_from is null or l.available_from <= now())
      on conflict do nothing returning lesson_id, batch_id)
    select m.institute_id, m.id as module_id, m.title as module_title, f.batch_id, count(*) as lessons,
      (array_agg(l.id order by l.position, l.id))[1] as lesson_id,
      string_agg(l.title, ', ' order by l.position, l.id) as titles
    from fresh f join public.lessons l on l.id = f.lesson_id join public.learning_modules m on m.id = l.module_id
    group by m.id, f.batch_id
  loop
    perform app.notify(v.institute_id, array(select s.user_id from public.enrollments e
        join public.students s on s.id = e.student_id
        where e.batch_id = v.batch_id and e.status = 'active' and s.user_id is not null), 'announcement',
      case v.lessons when 1 then 'New lesson in ' else v.lessons || ' new lessons in ' end || v.module_title,
      left(v.titles, 200),
      case v.lessons when 1 then '/learning/lessons/' || v.lesson_id else '/learning/' || v.module_id end,
      'lesson:' || v.lesson_id || ':' || v.batch_id);
  end loop;
end $$;
select cron.schedule('lesson-notices', '*/15 * * * *', 'select app.notify_new_lessons()');

-- ---------------------------------------------------------------------------
-- Work returned for correction
-- ---------------------------------------------------------------------------

create table public.assignment_returns (
  submission_id uuid primary key,
  institute_id uuid not null,
  comment text not null check (length(trim(comment)) between 1 and 5000),
  returned_by uuid references public.profiles (id) on delete set null,
  returned_at timestamptz not null default now(),
  foreign key (institute_id, submission_id) references public.assignment_submissions (institute_id, id)
);
select app.setup_table('assignment_returns', true);
-- Whoever may read the work may read why it came back.
create policy "Read returns" on public.assignment_returns for select to authenticated
  using (submission_id in (select s.id from public.assignment_submissions s));
grant select on public.assignment_returns to authenticated;

create function public.return_submission(p_submission_id uuid, p_comment text)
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
  if length(trim(coalesce(p_comment, ''))) not between 1 and 5000 then
    perform app.fail('invalid_input', 'Write what the student should correct');
  end if;
  perform 1 from public.enrollments where id = s.enrollment_id for update;
  if exists (select 1 from public.assignment_submissions where assignment_id = s.assignment_id
             and enrollment_id = s.enrollment_id and attempt_no > s.attempt_no) then
    perform app.fail('invalid_state', 'The student handed in a newer version');
  end if;
  if exists (select 1 from public.assignment_evaluations where submission_id = s.id) then
    perform app.fail('invalid_state', 'This work is already marked');
  end if;
  if s.attempt_no >= 20 then
    perform app.fail('limit_exceeded', 'The student has handed in this assignment 20 times');
  end if;
  insert into public.assignment_returns (submission_id, institute_id, comment, returned_by)
    values (s.id, s.institute_id, trim(p_comment), auth.uid()) on conflict (submission_id) do nothing;
  if not found then
    perform app.fail('invalid_state', 'This work is already returned');
  end if;
  perform app.notify(s.institute_id, app.family_accounts(array[s.enrollment_id]), 'assignment',
    'Correct your work: ' || a.title, null, '/assignments/' || a.id, 'returned:' || s.id);
end $$;

-- As before. Returned work may come back after the due date, and is late only if the first version was.
create or replace function public.submit_assignment(p_assignment_id uuid, p_body text, p_storage_path text, p_file_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v public.assignments;
  v_enrollment uuid := app.submitting_enrollment(p_assignment_id);
  v_last public.assignment_submissions;
  v_is_returned boolean;
  v_id uuid;
begin
  if v_enrollment is null then
    perform app.fail('not_found');
  end if;
  select * into v from public.assignments where id = p_assignment_id;
  -- Serializes two submissions of one student.
  perform 1 from public.enrollments where id = v_enrollment for update;
  select * into v_last from public.assignment_submissions
    where assignment_id = v.id and enrollment_id = v_enrollment order by attempt_no desc limit 1;
  v_is_returned := exists (select 1 from public.assignment_returns where submission_id = v_last.id);
  if now() > v.due_at and not v.allow_late and not v_is_returned then
    perform app.fail('window_closed', 'The due date has passed');
  end if;
  if exists (select 1 from public.assignment_submissions s join public.assignment_evaluations x on x.submission_id = s.id
             where s.assignment_id = v.id and s.enrollment_id = v_enrollment) then
    perform app.fail('invalid_state', 'Your work is already marked');
  end if;
  if p_storage_path is not null and not exists (select 1 from storage.objects
      where bucket_id = 'submissions' and name = p_storage_path) then
    perform app.fail('invalid_input', 'The file was not uploaded');
  end if;
  if v_last.attempt_no >= 20 then
    perform app.fail('limit_exceeded', 'You have handed in this assignment 20 times');
  end if;
  insert into public.assignment_submissions
      (institute_id, assignment_id, enrollment_id, attempt_no, body, storage_path, file_name, is_late)
    values (v.institute_id, v.id, v_enrollment, coalesce(v_last.attempt_no, 0) + 1, nullif(trim(p_body), ''), p_storage_path,
      p_file_name, case when v_is_returned then v_last.is_late else now() > v.due_at end) returning id into v_id;
  return v_id;
exception when check_violation then
  perform app.fail('invalid_input', 'Write an answer or attach a file');
end $$;

-- ---------------------------------------------------------------------------
-- One reminder in the last day before the due date, to families whose work is missing
-- ---------------------------------------------------------------------------

create function app.send_assignment_reminders()
returns void language plpgsql security definer set search_path = '' as $$
declare v record;
begin
  for v in
    select a.id, a.institute_id, a.title, to_char(a.due_at at time zone i.time_zone, 'DD Mon YYYY, HH24:MI') as due,
      array(select e.id from public.enrollments e where e.batch_id = a.batch_id and e.status = 'active'
        and not exists (select 1 from public.assignment_submissions s
          where s.assignment_id = a.id and s.enrollment_id = e.id)) as missing
    from public.assignments a join public.institute_settings i on i.institute_id = a.institute_id
    -- Someone who heard of it half a day ago needs no reminder yet.
    where a.published_at < now() - interval '12 hours' and a.due_at > now() and a.due_at <= now() + interval '24 hours'
  loop
    perform app.notify(v.institute_id, app.family_accounts(v.missing), 'assignment', 'Due soon: ' || v.title,
      'Hand in by ' || v.due, '/assignments/' || v.id, 'assignment-due:' || v.id);
  end loop;
end $$;
select cron.schedule('assignment-reminders', '5 * * * *', 'select app.send_assignment_reminders()');

revoke execute on function app.studying_enrollment(uuid), app.notify_new_lessons(), app.send_assignment_reminders(),
  public.save_lesson_question(uuid, uuid, int, text, text[], int[], text), public.check_lesson_quiz(uuid, jsonb),
  public.lesson_participation(uuid), public.return_submission(uuid, text) from public, anon;
grant execute on function public.save_lesson_question(uuid, uuid, int, text, text[], int[], text),
  public.check_lesson_quiz(uuid, jsonb), public.lesson_participation(uuid), public.return_submission(uuid, text)
  to authenticated;
