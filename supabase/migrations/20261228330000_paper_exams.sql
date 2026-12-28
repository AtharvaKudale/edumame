-- Exams on paper with answer sheets that a computer reads, photos of handwritten answers, and pen marks on them.
alter table public.exams add column is_on_paper boolean not null default false,
  add check (not (is_on_paper and (shuffle_questions or shuffle_options)));
grant insert (is_on_paper), update (is_on_paper) on public.exams to authenticated;

alter table public.exam_answers add column file_path text check (length(file_path) <= 300),
  add column file_type text check (file_type in ('application/pdf', 'image/png', 'image/jpeg', 'image/webp'));
create unique index on public.exam_answers (file_path) where file_path is not null;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('exam-answers', 'exam-answers', false, 10485760, array['application/pdf', 'image/png', 'image/jpeg', 'image/webp']);

-- ---------------------------------------------------------------------------
-- Attempts
-- ---------------------------------------------------------------------------

-- As before. An answer with a file, and a written answer on paper, wait for a person.
create or replace function app.close_attempt(p_attempt uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare a public.exam_attempts;
begin
  select * into a from public.exam_attempts where id = p_attempt for update;
  if a.status <> 'in_progress' then
    return;
  end if;
  insert into public.exam_evaluations (answer_id, institute_id, marks, is_auto)
    select n.id, n.institute_id, case
        when n.selected_option_ids = '{}' and coalesce(trim(n.answer_text), '') = '' then 0
        when k.correct_option_ids <@ n.selected_option_ids and n.selected_option_ids <@ k.correct_option_ids then eq.marks
        else -eq.negative_marks end, true
    from public.exam_answers n
    join public.exam_questions eq on eq.id = n.exam_question_id
    join public.questions q on q.id = eq.question_id
    join public.question_answer_keys k on k.question_id = q.id
    where n.attempt_id = a.id and (q.kind in ('single', 'multiple', 'true_false')
      or (coalesce(trim(n.answer_text), '') = '' and n.file_path is null))
    on conflict (answer_id) do nothing;
  update public.exam_attempts set submitted_at = least(now(), a.expires_at),
    status = case when exists (select 1 from public.exam_answers n where n.attempt_id = a.id
      and not exists (select 1 from public.exam_evaluations v where v.answer_id = n.id)) then 'submitted' else 'evaluated' end
    where id = a.id;
end $$;

create function app.refuse_online_attempt() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'in_progress' and exists (select 1 from public.exams where id = new.exam_id and is_on_paper) then
    perform app.fail('invalid_state', 'This exam is on paper');
  end if;
  return new;
end $$;
create trigger refuse_online before insert on public.exam_attempts
  for each row execute function app.refuse_online_attempt();

-- The question of a running attempt that still takes an answer. Fails for every other one.
create function app.open_answer(p_attempt_id uuid, p_exam_question_id uuid)
returns public.questions language plpgsql security definer set search_path = '' as $$
declare
  a public.exam_attempts := app.own_attempt(p_attempt_id);
  q public.questions;
  v_section uuid;
begin
  -- Waits for a closing attempt, and keeps it from closing during this save.
  select * into a from public.exam_attempts where id = a.id for update;
  if a.status <> 'in_progress' or now() > a.expires_at
     or not exists (select 1 from public.exams where id = a.exam_id and status = 'published') then
    perform app.fail('window_closed', 'The time for this exam is over');
  end if;
  select section_id into v_section from public.exam_questions where id = p_exam_question_id and exam_id = a.exam_id;
  if not found then
    perform app.fail('not_found');
  end if;
  select qu.* into q from public.exam_questions eq join public.questions qu on qu.id = eq.question_id
    where eq.id = p_exam_question_id;
  -- Five seconds let the last answer of a section arrive.
  if exists (select 1 from app.section_windows(a.id) s where s.section_id = v_section
      and (now() < s.starts_at or now() > s.ends_at + interval '5 seconds')) then
    perform app.fail('window_closed', 'The time for this section is over');
  end if;
  return q;
end $$;

create or replace function public.save_exam_answer(p_attempt_id uuid, p_exam_question_id uuid, p_selected_option_ids uuid[],
  p_answer_text text)
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare
  q public.questions := app.open_answer(p_attempt_id, p_exam_question_id);
  v_selected uuid[] := coalesce((select array_agg(distinct o) from unnest(p_selected_option_ids) o), '{}');
begin
  if exists (select 1 from unnest(v_selected) o where o not in
      (select id from public.question_options where question_id = q.id))
     or (q.kind in ('single', 'true_false') and cardinality(v_selected) > 1) then
    perform app.fail('invalid_input');
  end if;
  update public.exam_answers set selected_option_ids = v_selected,
    answer_text = case when q.kind in ('short', 'long') then p_answer_text end, saved_at = now()
    where attempt_id = p_attempt_id and exam_question_id = p_exam_question_id;
  return now();
exception when check_violation then
  perform app.fail('invalid_input', 'The answer is too long');
end $$;

-- A photo or PDF of a handwritten answer. Null takes it away again.
create function public.attach_exam_file(p_attempt_id uuid, p_exam_question_id uuid, p_path text, p_type text)
returns void language plpgsql security definer set search_path = '' as $$
declare q public.questions := app.open_answer(p_attempt_id, p_exam_question_id);
begin
  if q.kind not in ('short', 'long') then
    perform app.fail('invalid_input', 'Only a written answer takes a file');
  end if;
  if p_path is not null and (app.path_uuid(p_path, 2) is distinct from p_attempt_id or p_type is null or not exists (
      select 1 from storage.objects where bucket_id = 'exam-answers' and name = p_path)) then
    perform app.fail('invalid_input', 'The file was not uploaded');
  end if;
  update public.exam_answers set file_path = p_path, file_type = case when p_path is not null then p_type end, saved_at = now()
    where attempt_id = p_attempt_id and exam_question_id = p_exam_question_id;
exception when check_violation or unique_violation then
  perform app.fail('invalid_input', 'Use a photo or a PDF');
end $$;

-- As before, and tells whether an answer has a file.
create or replace function public.get_attempt_paper(p_attempt_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  a public.exam_attempts := app.own_attempt(p_attempt_id);
  w record;
begin
  if a.status <> 'in_progress' or now() > a.expires_at then
    perform app.fail('window_closed', 'This attempt is closed');
  end if;
  select * into w from app.section_windows(a.id) s where now() >= s.starts_at and now() < s.ends_at;
  return (select jsonb_build_object('attempt_id', a.id, 'title', x.title, 'instructions', x.instructions,
      'server_time', now(), 'expires_at', a.expires_at,
      'section', case when w.section_id is not null then jsonb_build_object('id', w.section_id, 'title', w.title,
        'number', w.number, 'sections', w.sections, 'ends_at', w.ends_at) end,
      'questions', (select jsonb_agg(jsonb_build_object(
          'exam_question_id', eq.id, 'kind', q.kind, 'prompt', q.prompt, 'marks', eq.marks,
          'image_question_id', case when q.image_path is not null then q.id end, 'section_title', s.title,
          'negative_marks', eq.negative_marks, 'selected_option_ids', n.selected_option_ids, 'answer_text', n.answer_text, 'has_file', n.file_path is not null,
          'options', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'body', o.body)
              order by case when x.shuffle_options and q.kind <> 'true_false' then md5(a.id::text || o.id) end, o.position), '[]')
            from public.question_options o where o.question_id = q.id))
          order by s.position, case when x.shuffle_questions then md5(a.id::text || eq.id) end, eq.position, eq.id)
        from public.exam_questions eq join public.questions q on q.id = eq.question_id
        join public.exam_answers n on n.exam_question_id = eq.id and n.attempt_id = a.id
        left join public.exam_sections s on s.id = eq.section_id
        where eq.exam_id = x.id and (w.section_id is null or eq.section_id = w.section_id)))
    from public.exams x where x.id = a.exam_id and x.status = 'published');
end $$;

create or replace function public.get_attempt_review(p_attempt_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare a public.exam_attempts := app.own_attempt(p_attempt_id);
begin
  if not exists (select 1 from public.exams where id = a.exam_id and results_published_at is not null) then
    perform app.fail('not_permitted', 'The results are not published yet');
  end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('kind', q.kind, 'prompt', q.prompt, 'max_marks', eq.marks,
      'image_question_id', case when q.image_path is not null then q.id end,
      'answer_id', n.id, 'has_file', n.file_path is not null, 'marks', e.marks, 'feedback', e.feedback, 'answer_text', n.answer_text, 'model_answer', k.model_answer,
      'explanation', k.explanation,
      'options', (select coalesce(jsonb_agg(jsonb_build_object('body', o.body,
          'is_selected', o.id = any (n.selected_option_ids), 'is_correct', o.id = any (k.correct_option_ids))
          order by case when x.shuffle_options and q.kind <> 'true_false' then md5(a.id::text || o.id) end, o.position), '[]')
        from public.question_options o where o.question_id = q.id))
      order by s.position, case when x.shuffle_questions then md5(a.id::text || eq.id) end, eq.position, eq.id), '[]')
    from public.exam_answers n join public.exam_questions eq on eq.id = n.exam_question_id
    join public.exams x on x.id = eq.exam_id
    join public.questions q on q.id = eq.question_id
    join public.question_answer_keys k on k.question_id = q.id
    left join public.exam_sections s on s.id = eq.section_id
    left join public.exam_evaluations e on e.answer_id = n.id where n.attempt_id = a.id);
end $$;

-- ---------------------------------------------------------------------------
-- Answer sheets
-- ---------------------------------------------------------------------------

-- The numbers of a printed paper follow this order.
create function app.paper_order(p_exam uuid)
returns table (exam_question_id uuid, number bigint) language sql stable security definer set search_path = '' as $$
  select eq.id, row_number() over (order by s.position, eq.position, eq.id) from public.exam_questions eq
  left join public.exam_sections s on s.id = eq.section_id where eq.exam_id = p_exam
$$;

-- Enrollments whose papers the user marks.
create function app.marked_enrollments(p_exam uuid)
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(e.id), '{}') from public.exams x join public.exam_batches b on b.exam_id = x.id
  join public.enrollments e on e.batch_id = b.batch_id
  where x.id = p_exam and (app.has(x.institute_id, 'exams.evaluate') or app.teaches(b.batch_id, x.subject_id, 'exams.evaluate'))
    and (e.status = 'active' or exists (select 1 from public.exam_attempts a where a.exam_id = x.id and a.enrollment_id = e.id))
$$;

-- What a sheet needs: the students, and how many options each choice question has. Never a key.
create function public.get_answer_sheets(p_exam_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  x public.exams;
  v_enrollments uuid[] := app.marked_enrollments(p_exam_id);
begin
  select * into x from public.exams where id = p_exam_id;
  if cardinality(v_enrollments) = 0 or x.status <> 'published' or not x.is_on_paper then
    perform app.fail('not_found');
  end if;
  return jsonb_build_object('title', x.title, 'is_open', x.results_published_at is null,
    'questions', (select coalesce(jsonb_agg(jsonb_build_object('id', eq.id, 'number', o.number, 'kind', q.kind,
        'options', (select count(*) from public.question_options where question_id = q.id)) order by o.number), '[]')
      from app.paper_order(x.id) o join public.exam_questions eq on eq.id = o.exam_question_id
      join public.questions q on q.id = eq.question_id where q.kind in ('single', 'multiple', 'true_false')),
    'students', (select jsonb_agg(jsonb_build_object('enrollment_id', e.id, 'name', s.full_name,
        'admission_no', s.admission_no, 'batch_id', b.id, 'batch', c.name || ' ' || b.name, 'attempt_id', a.id,
        'read', (select count(*) from public.exam_answers n join public.exam_evaluations v on v.answer_id = n.id and v.is_auto
          where n.attempt_id = a.id)) order by b.name, s.full_name)
      from public.enrollments e join public.students s on s.id = e.student_id join public.batches b on b.id = e.batch_id
      join public.courses c on c.id = b.course_id
      left join public.exam_attempts a on a.exam_id = x.id and a.enrollment_id = e.id where e.id = any (v_enrollments)));
end $$;

-- p_answers: {"<exam question>": [1, 3]} with the numbers of the filled options, for the questions of one sheet.
-- Reading a sheet again needs p_replace.
create function public.save_answer_sheet(p_exam_id uuid, p_enrollment_id uuid, p_answers jsonb, p_replace boolean default false)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  x public.exams;
  a public.exam_attempts;
  v_ids uuid[];
begin
  if not p_enrollment_id = any (app.marked_enrollments(p_exam_id)) then
    perform app.fail('not_found');
  end if;
  select * into x from public.exams where id = p_exam_id for update;
  if x.status <> 'published' or not x.is_on_paper or x.results_published_at is not null or now() < x.opens_at then
    perform app.fail('invalid_state', 'This exam takes no answer sheets now');
  end if;
  if jsonb_typeof(p_answers) is distinct from 'object' or p_answers = '{}' then
    perform app.fail('invalid_input', 'The sheet has no answers');
  end if;
  select array_agg(eq.id) into v_ids from public.exam_questions eq join public.questions q on q.id = eq.question_id
    where eq.exam_id = x.id and q.kind in ('single', 'multiple', 'true_false') and p_answers ? eq.id::text;
  if coalesce(cardinality(v_ids), 0) <> (select count(*) from jsonb_object_keys(p_answers))
     or exists (select 1 from jsonb_each(p_answers) t where jsonb_typeof(t.value) <> 'array') then
    perform app.fail('invalid_input', 'The sheet belongs to another exam');
  end if;

  select * into a from public.exam_attempts where exam_id = x.id and enrollment_id = p_enrollment_id;
  if not found then
    insert into public.exam_attempts (institute_id, exam_id, enrollment_id, attempt_no, expires_at, submitted_at, status)
      values (x.institute_id, x.id, p_enrollment_id, 1, now(), now(), 'submitted') returning * into a;
    insert into public.exam_answers (institute_id, attempt_id, exam_question_id)
      select x.institute_id, a.id, id from public.exam_questions where exam_id = x.id;
  elsif not coalesce(p_replace, false) and exists (select 1 from public.exam_answers n
      join public.exam_evaluations v on v.answer_id = n.id where n.attempt_id = a.id and n.exam_question_id = any (v_ids)) then
    perform app.fail('duplicate', 'This sheet was read before');
  end if;

  update public.exam_answers n set saved_at = now(), selected_option_ids = coalesce((
      select array_agg(o.id order by o.position) from public.exam_questions eq
      join public.question_options o on o.question_id = eq.question_id
      where eq.id = n.exam_question_id and to_jsonb(o.position) <@ (p_answers -> eq.id::text)), '{}')
    where n.attempt_id = a.id and n.exam_question_id = any (v_ids);
  insert into public.exam_evaluations (answer_id, institute_id, marks, is_auto, evaluated_by)
    select n.id, n.institute_id, case when n.selected_option_ids = '{}' then 0
        when k.correct_option_ids <@ n.selected_option_ids and n.selected_option_ids <@ k.correct_option_ids then eq.marks
        else -eq.negative_marks end, true, auth.uid()
    from public.exam_answers n join public.exam_questions eq on eq.id = n.exam_question_id
    join public.question_answer_keys k on k.question_id = eq.question_id
    where n.attempt_id = a.id and n.exam_question_id = any (v_ids)
    on conflict (answer_id) do update set marks = excluded.marks, is_auto = true, evaluated_by = excluded.evaluated_by, feedback = null;
  update public.exam_attempts set status = case when exists (select 1 from public.exam_answers n where n.attempt_id = a.id
      and not exists (select 1 from public.exam_evaluations v where v.answer_id = n.id)) then 'submitted' else 'evaluated' end
    where id = a.id;
  return a.id;
end $$;

-- A scan of a written answer on paper, added by the person who marks it.
create function public.attach_paper_scan(p_answer_id uuid, p_path text, p_type text)
returns void language plpgsql security definer set search_path = '' as $$
declare v record;
begin
  select n.id, n.attempt_id, x.is_on_paper, x.results_published_at, q.kind into v from public.exam_answers n
    join public.exam_attempts a on a.id = n.attempt_id join public.exams x on x.id = a.exam_id
    join public.exam_questions eq on eq.id = n.exam_question_id join public.questions q on q.id = eq.question_id
    where n.id = p_answer_id;
  if not found or not v.attempt_id = any ((select app.staff_attempts('exams.evaluate'))::uuid[]) then
    perform app.fail('not_found');
  end if;
  if not v.is_on_paper or v.results_published_at is not null or v.kind not in ('short', 'long') then
    perform app.fail('invalid_state', 'This answer takes no scan');
  end if;
  if p_path is null or p_type is null or app.path_uuid(p_path, 2) is distinct from v.attempt_id or not exists (
      select 1 from storage.objects where bucket_id = 'exam-answers' and name = p_path) then
    perform app.fail('invalid_input', 'The file was not uploaded');
  end if;
  delete from public.pen_marks where answer_id = v.id;
  update public.exam_answers set file_path = p_path, file_type = p_type, saved_at = now() where id = v.id;
exception when check_violation or unique_violation then
  perform app.fail('invalid_input', 'Use a photo or a PDF');
end $$;

-- ---------------------------------------------------------------------------
-- Pen marks
-- ---------------------------------------------------------------------------

-- One row for each page of a file that a student handed in.
create table public.pen_marks (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  submission_id uuid,
  answer_id uuid,
  page smallint not null check (page between 1 and 100),
  -- [{"tool": "pen", "color": "red", "points": [0.1, 0.2, ...]}], measured in widths of the page.
  marks jsonb not null check (jsonb_typeof(marks) = 'array' and pg_column_size(marks) <= 500000),
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  check (num_nonnulls(submission_id, answer_id) = 1),
  unique (submission_id, page),
  unique (answer_id, page),
  foreign key (institute_id, submission_id) references public.assignment_submissions (institute_id, id),
  foreign key (institute_id, answer_id) references public.exam_answers (institute_id, id)
);
-- Only the functions below reach it.
select app.setup_table('pen_marks');

-- Whether the user marks this paper ('write'), may see the marks on it ('read'), or neither (null).
create function app.pen_access(p_submission_id uuid, p_answer_id uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case
    when p_submission_id is not null then (
      select case
        when app.has(t.institute_id, 'submissions.evaluate') or app.teaches(t.batch_id, t.subject_id, 'submissions.evaluate') then 'write'
        when app.has(t.institute_id, 'submissions.read') or app.teaches(t.batch_id, t.subject_id, 'submissions.read') then 'read'
        when v.published_at is not null
          and s.enrollment_id = any ((select app.family_enrollments('submissions.read'))::uuid[]) then 'read' end
      from public.assignment_submissions s join public.assignments t on t.id = s.assignment_id
      left join public.assignment_evaluations v on v.submission_id = s.id where s.id = p_submission_id)
    else (
      select case
        when a.id = any ((select app.staff_attempts('exams.evaluate'))::uuid[]) then
          case when a.status = 'in_progress' or x.results_published_at is not null then 'read' else 'write' end
        when x.results_published_at is not null
          and a.enrollment_id = any ((select app.family_enrollments('exams.attempt'))::uuid[]) then 'read' end
      from public.exam_answers n join public.exam_attempts a on a.id = n.attempt_id
      join public.exams x on x.id = a.exam_id where n.id = p_answer_id) end
$$;

-- The marks of all pages and what the page about them shows. Null without access.
create function public.get_marking(p_submission_id uuid, p_answer_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('can_write', app.pen_access(p_submission_id, p_answer_id) = 'write',
    'title', t.title, 'student', t.student, 'attempt_id', t.attempt_id,
    'assignment_id', t.assignment_id, 'pages', (
      select coalesce(jsonb_object_agg(m.page, m.marks), '{}') from public.pen_marks m
      where m.submission_id = p_submission_id or m.answer_id = p_answer_id))
  from (
    select g.title, p.full_name as student, null::uuid as attempt_id, g.id as assignment_id
      from public.assignment_submissions s join public.assignments g on g.id = s.assignment_id
      join public.enrollments e on e.id = s.enrollment_id join public.students p on p.id = e.student_id
      where s.id = p_submission_id and s.storage_path is not null
    union all
    select x.title, p.full_name, a.id, null from public.exam_answers n join public.exam_attempts a on a.id = n.attempt_id
      join public.exams x on x.id = a.exam_id
      join public.enrollments e on e.id = a.enrollment_id join public.students p on p.id = e.student_id
      where n.id = p_answer_id and n.file_path is not null) t
  where num_nonnulls(p_submission_id, p_answer_id) = 1 and app.pen_access(p_submission_id, p_answer_id) is not null
$$;

-- An empty list takes the marks of the page away.
create function public.save_pen_marks(p_submission_id uuid, p_answer_id uuid, p_page int, p_marks jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare v_institute uuid;
begin
  if num_nonnulls(p_submission_id, p_answer_id) <> 1 or app.pen_access(p_submission_id, p_answer_id) is distinct from 'write' then
    perform app.fail('not_found');
  end if;
  select institute_id into v_institute from public.assignment_submissions where id = p_submission_id and storage_path is not null
    union all select institute_id from public.exam_answers where id = p_answer_id and file_path is not null;
  if v_institute is null then
    perform app.fail('invalid_state', 'There is no file to write on');
  end if;
  delete from public.pen_marks where page = p_page
    and (submission_id = p_submission_id or answer_id = p_answer_id);
  if p_marks is distinct from '[]' then
    insert into public.pen_marks (institute_id, submission_id, answer_id, page, marks, updated_by)
      values (v_institute, p_submission_id, p_answer_id, p_page, p_marks, auth.uid());
  end if;
exception when check_violation or not_null_violation or numeric_value_out_of_range then
  perform app.fail('invalid_input', 'There are too many marks on this page');
end $$;

-- ---------------------------------------------------------------------------
-- Files
-- ---------------------------------------------------------------------------

-- The student who wrote it and the people who mark it.
create function public.exam_answer_file(p_answer_id uuid)
returns table (path text, type text) language sql stable security definer set search_path = '' as $$
  select n.file_path, n.file_type from public.exam_answers n join public.exam_attempts a on a.id = n.attempt_id
  where n.id = p_answer_id and n.file_path is not null and (
    a.id = any ((select app.staff_attempts('exams.evaluate'))::uuid[])
    or a.enrollment_id = any ((select app.family_enrollments('exams.attempt'))::uuid[]))
$$;
create function app.can_read_exam_file(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.exam_answers n, public.exam_answer_file(n.id) f where n.file_path = p_name)
$$;
create function app.can_add_exam_file(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.exam_attempts a join public.exams x on x.id = a.exam_id
    where a.id = app.path_uuid(p_name, 2) and a.institute_id = app.path_uuid(p_name, 1) and (
      (a.status = 'in_progress' and now() <= a.expires_at
        and a.enrollment_id = any ((select app.family_enrollments('exams.attempt'))::uuid[]))
      or (x.is_on_paper and x.results_published_at is null
        and a.id = any ((select app.staff_attempts('exams.evaluate'))::uuid[]))))
$$;
create policy "Read exam files" on storage.objects for select to authenticated
  using (bucket_id = 'exam-answers' and app.can_read_exam_file(objects.name));
create policy "Upload exam files" on storage.objects for insert to authenticated
  with check (bucket_id = 'exam-answers' and app.can_add_exam_file(objects.name));

revoke execute on function app.open_answer(uuid, uuid), app.paper_order(uuid), app.marked_enrollments(uuid),
  app.pen_access(uuid, uuid), app.can_read_exam_file(text), app.can_add_exam_file(text),
  public.attach_exam_file(uuid, uuid, text, text), public.get_answer_sheets(uuid),
  public.save_answer_sheet(uuid, uuid, jsonb, boolean), public.attach_paper_scan(uuid, text, text),
  public.save_pen_marks(uuid, uuid, int, jsonb), public.get_marking(uuid, uuid), public.exam_answer_file(uuid) from public, anon;
grant execute on function app.can_read_exam_file(text), app.can_add_exam_file(text),
  public.attach_exam_file(uuid, uuid, text, text), public.get_answer_sheets(uuid),
  public.save_answer_sheet(uuid, uuid, jsonb, boolean), public.attach_paper_scan(uuid, text, text),
  public.save_pen_marks(uuid, uuid, int, jsonb), public.get_marking(uuid, uuid), public.exam_answer_file(uuid) to authenticated;
