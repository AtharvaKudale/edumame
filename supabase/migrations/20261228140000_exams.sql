-- Milestone 8: question bank, exams, attempts, evaluation and results.
-- Students never read questions, answers or keys from tables. They only call functions.

create function app.teaching_subjects(p_permission text)
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct t.subject_id), '{}') from app.teaching() t
  where t.institute_id = any ((select app.granted(p_permission, 'assigned'))::uuid[])
$$;

create table public.question_banks (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  subject_id uuid not null,
  name text not null check (length(trim(name)) between 1 and 120),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (institute_id, id),
  unique (subject_id, name),
  foreign key (institute_id, subject_id) references public.subjects (institute_id, id)
);

create table public.questions (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  bank_id uuid not null,
  kind text not null check (kind in ('single', 'multiple', 'true_false', 'short', 'long')),
  prompt text not null check (length(trim(prompt)) between 1 and 5000),
  topic text check (length(topic) <= 120),
  default_marks numeric(6, 2) not null check (default_marks > 0),
  supersedes_id uuid references public.questions (id),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (institute_id, id),
  foreign key (institute_id, bank_id) references public.question_banks (institute_id, id)
);
create index on public.questions (bank_id);

create table public.question_options (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  question_id uuid not null,
  body text not null check (length(trim(body)) between 1 and 1000),
  position smallint not null,
  unique (question_id, position),
  foreign key (institute_id, question_id) references public.questions (institute_id, id)
);

create table public.question_answer_keys (
  question_id uuid primary key,
  institute_id uuid not null,
  correct_option_ids uuid[] not null default '{}',
  model_answer text check (length(model_answer) <= 5000),
  explanation text check (length(explanation) <= 5000),
  updated_at timestamptz not null default now(),
  foreign key (institute_id, question_id) references public.questions (institute_id, id)
);

create table public.exams (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  subject_id uuid not null,
  title text not null check (length(trim(title)) between 1 and 150),
  instructions text check (length(instructions) <= 10000),
  opens_at timestamptz not null,
  closes_at timestamptz not null,
  duration_minutes integer not null check (duration_minutes between 1 and 600),
  max_attempts smallint not null default 1 check (max_attempts between 1 and 10),
  pass_marks numeric(7, 2) not null default 0 check (pass_marks >= 0),
  status text not null default 'draft' check (status in ('draft', 'published', 'cancelled')),
  results_published_at timestamptz,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (institute_id, id),
  foreign key (institute_id, subject_id) references public.subjects (institute_id, id),
  check (closes_at > opens_at)
);
create index on public.exams (institute_id, opens_at);

create table public.exam_batches (
  institute_id uuid not null,
  exam_id uuid not null,
  batch_id uuid not null,
  primary key (exam_id, batch_id),
  foreign key (institute_id, exam_id) references public.exams (institute_id, id),
  foreign key (institute_id, batch_id) references public.batches (institute_id, id)
);
create index on public.exam_batches (batch_id);

create table public.exam_questions (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  exam_id uuid not null,
  question_id uuid not null,
  position smallint not null,
  marks numeric(6, 2) not null check (marks > 0),
  negative_marks numeric(6, 2) not null default 0 check (negative_marks >= 0),
  unique (institute_id, id),
  unique (exam_id, question_id),
  foreign key (institute_id, exam_id) references public.exams (institute_id, id),
  foreign key (institute_id, question_id) references public.questions (institute_id, id),
  check (negative_marks <= marks)
);
create index on public.exam_questions (question_id);

create table public.exam_attempts (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  exam_id uuid not null,
  enrollment_id uuid not null,
  attempt_no smallint not null,
  started_at timestamptz not null default now(),
  expires_at timestamptz not null,
  submitted_at timestamptz,
  status text not null default 'in_progress' check (status in ('in_progress', 'submitted', 'evaluated')),
  unique (institute_id, id),
  unique (exam_id, enrollment_id, attempt_no),
  foreign key (institute_id, exam_id) references public.exams (institute_id, id),
  foreign key (institute_id, enrollment_id) references public.enrollments (institute_id, id)
);
create index on public.exam_attempts (enrollment_id);
create index exam_attempts_open on public.exam_attempts (expires_at) where status = 'in_progress';

create table public.exam_answers (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  attempt_id uuid not null,
  exam_question_id uuid not null,
  selected_option_ids uuid[] not null default '{}',
  answer_text text check (length(answer_text) <= 20000),
  saved_at timestamptz,
  unique (institute_id, id),
  unique (attempt_id, exam_question_id),
  foreign key (institute_id, attempt_id) references public.exam_attempts (institute_id, id),
  foreign key (institute_id, exam_question_id) references public.exam_questions (institute_id, id)
);

create table public.exam_evaluations (
  answer_id uuid primary key,
  institute_id uuid not null,
  marks numeric(6, 2) not null,
  feedback text check (length(feedback) <= 5000),
  is_auto boolean not null default false,
  evaluated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  foreign key (institute_id, answer_id) references public.exam_answers (institute_id, id)
);

create table public.exam_results (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  exam_id uuid not null,
  enrollment_id uuid not null,
  attempt_id uuid not null,
  total_marks numeric(7, 2) not null,
  max_marks numeric(7, 2) not null check (max_marks > 0),
  is_passed boolean not null,
  grade text,
  published_at timestamptz not null default now(),
  unique (institute_id, id),
  unique (exam_id, enrollment_id),
  foreign key (institute_id, exam_id) references public.exams (institute_id, id),
  foreign key (institute_id, enrollment_id) references public.enrollments (institute_id, id),
  foreign key (institute_id, attempt_id) references public.exam_attempts (institute_id, id)
);
create index on public.exam_results (enrollment_id);

-- ---------------------------------------------------------------------------
-- Access
-- ---------------------------------------------------------------------------

-- Exams a member of staff reaches: all with the institute scope, otherwise the
-- own ones and those of the subjects and batches the user teaches.
create function app.staff_exams(p_permission text)
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(x.id), '{}') from public.exams x
  where x.institute_id = any ((select app.granted(p_permission))::uuid[])
    or (x.subject_id = any ((select app.teaching_subjects(p_permission))::uuid[]) and (x.created_by = (select auth.uid())
      or exists (select 1 from public.exam_batches b where b.exam_id = x.id
        and (b.batch_id, x.subject_id) in (select batch_id, subject_id from app.teaching_pairs(p_permission)))))
$$;

create function app.staff_attempts(p_permission text)
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(a.id), '{}') from public.exam_attempts a
  join public.exams x on x.id = a.exam_id join public.enrollments e on e.id = a.enrollment_id
  where a.institute_id = any ((select app.granted(p_permission))::uuid[])
    or (e.batch_id, x.subject_id) in (select batch_id, subject_id from app.teaching_pairs(p_permission))
$$;

-- Changing or publishing a whole exam needs the subject in every batch of the exam.
create function app.controls_exam(p_exam uuid, p_permission text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.exams x where x.id = p_exam and (app.has(x.institute_id, p_permission)
    or (x.id = any ((select app.staff_exams(p_permission))::uuid[]) and not exists (
      select 1 from public.exam_batches b where b.exam_id = x.id
        and not app.teaches(b.batch_id, x.subject_id, p_permission)))))
$$;

create function app.family_exams()
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct x.id), '{}') from public.exams x
  where x.status <> 'draft' and x.institute_id = any ((select app.member_institutes())::uuid[]) and (
    exists (select 1 from public.exam_batches b where b.exam_id = x.id
      and b.batch_id = any ((select app.family_batches('exams.read'))::uuid[]))
    or (x.results_published_at is not null and exists (select 1 from public.exam_results r where r.exam_id = x.id
      and r.enrollment_id = any ((select app.family_enrollments('results.read'))::uuid[]))))
$$;

create function app.lock_exam_parts() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.exams where id = coalesce(new.exam_id, old.exam_id) and status <> 'draft') then
    perform app.fail('invalid_state', 'Only a draft exam can change');
  end if;
  return coalesce(new, old);
end $$;
create trigger lock_parts before insert or update or delete on public.exam_batches
  for each row execute function app.lock_exam_parts();
create trigger lock_parts before insert or update or delete on public.exam_questions
  for each row execute function app.lock_exam_parts();

create function app.check_exam_question() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.questions q join public.question_banks b on b.id = q.bank_id
      join public.exams x on x.id = new.exam_id and x.subject_id = b.subject_id
      where q.id = new.question_id and q.archived_at is null) then
    perform app.fail('invalid_input', 'The question must belong to the subject of the exam');
  end if;
  if new.position is null then
    select coalesce(max(position), 0) + 1 into new.position from public.exam_questions where exam_id = new.exam_id;
  end if;
  return new;
end $$;
create trigger check_question before insert on public.exam_questions
  for each row execute function app.check_exam_question();

select app.setup_table('question_banks', true);
select app.setup_table('questions', true);
select app.setup_table('question_options');
select app.setup_table('question_answer_keys');
select app.setup_table('exams', true);
select app.setup_table('exam_batches', true);
select app.setup_table('exam_questions', true);
select app.setup_table('exam_attempts');
select app.setup_table('exam_answers');
select app.setup_table('exam_evaluations', true);
select app.setup_table('exam_results', true);

create policy "Read banks" on public.question_banks for select to authenticated
  using (institute_id = any ((select app.granted('questions.manage'))::uuid[])
    or subject_id = any ((select app.teaching_subjects('questions.manage'))::uuid[]));
create policy "Write banks" on public.question_banks for insert to authenticated
  with check (institute_id = any ((select app.granted('questions.manage'))::uuid[])
    or subject_id = any ((select app.teaching_subjects('questions.manage'))::uuid[]));
create policy "Read questions" on public.questions for select to authenticated
  using (bank_id in (select b.id from public.question_banks b));
create policy "Read options" on public.question_options for select to authenticated
  using (question_id in (select q.id from public.questions q));
create policy "Read keys" on public.question_answer_keys for select to authenticated
  using (question_id in (select q.id from public.questions q));
grant select, insert (institute_id, subject_id, name) on public.question_banks to authenticated;
grant select on public.questions, public.question_options, public.question_answer_keys to authenticated;

create policy "Read exams" on public.exams for select to authenticated
  using (id = any ((select app.staff_exams('exams.read'))::uuid[])
    or created_by = (select auth.uid())
    or id = any ((select app.family_exams())::uuid[]));
create policy "Write exams" on public.exams for insert to authenticated
  with check (institute_id = any ((select app.granted('exams.manage'))::uuid[])
    or subject_id = any ((select app.teaching_subjects('exams.manage'))::uuid[]));
create policy "Edit draft exams" on public.exams for update to authenticated
  using (status = 'draft' and app.controls_exam(id, 'exams.manage')) with check (status = 'draft');
grant select,
  insert (institute_id, subject_id, title, instructions, opens_at, closes_at, duration_minutes, max_attempts, pass_marks),
  update (title, instructions, opens_at, closes_at, duration_minutes, max_attempts, pass_marks)
  on public.exams to authenticated;

create policy "Read exam batches" on public.exam_batches for select to authenticated
  using (exam_id = any ((select app.staff_exams('exams.read'))::uuid[]));
create policy "Write exam batches" on public.exam_batches for insert to authenticated
  with check (institute_id = any ((select app.granted('exams.manage'))::uuid[])
    or (exam_id = any ((select app.staff_exams('exams.manage'))::uuid[])
      and app.teaches(batch_id, (select x.subject_id from public.exams x where x.id = exam_id), 'exams.manage')));
create policy "Remove exam batches" on public.exam_batches for delete to authenticated
  using (app.controls_exam(exam_id, 'exams.manage'));
grant select, delete, insert (institute_id, exam_id, batch_id) on public.exam_batches to authenticated;

create policy "Read exam questions" on public.exam_questions for select to authenticated
  using (exam_id = any ((select app.staff_exams('exams.manage'))::uuid[]));
create policy "Write exam questions" on public.exam_questions for insert to authenticated
  with check (app.controls_exam(exam_id, 'exams.manage'));
create policy "Edit exam questions" on public.exam_questions for update to authenticated
  using (app.controls_exam(exam_id, 'exams.manage')) with check (app.controls_exam(exam_id, 'exams.manage'));
create policy "Remove exam questions" on public.exam_questions for delete to authenticated
  using (app.controls_exam(exam_id, 'exams.manage'));
grant select, delete, insert (institute_id, exam_id, question_id, position, marks, negative_marks),
  update (position, marks, negative_marks) on public.exam_questions to authenticated;

create policy "Read attempts" on public.exam_attempts for select to authenticated
  using (id = any ((select app.staff_attempts('exams.evaluate'))::uuid[])
    or enrollment_id = any ((select app.family_enrollments('exams.attempt'))::uuid[]));
create policy "Read answers" on public.exam_answers for select to authenticated
  using (attempt_id = any ((select app.staff_attempts('exams.evaluate'))::uuid[]));
create policy "Read evaluations" on public.exam_evaluations for select to authenticated
  using (answer_id in (select a.id from public.exam_answers a));
create policy "Read results" on public.exam_results for select to authenticated
  using (attempt_id = any ((select app.staff_attempts('results.read'))::uuid[])
    or enrollment_id = any ((select app.family_enrollments('results.read'))::uuid[]));
grant select on public.exam_attempts, public.exam_answers, public.exam_evaluations, public.exam_results to authenticated;

-- ---------------------------------------------------------------------------
-- Question bank
-- ---------------------------------------------------------------------------

-- p_options: [{"body": "...", "is_correct": true}]. Editing a question that a published
-- exam uses creates a new version, so past papers stay as they were.
create function public.save_question(p_bank_id uuid, p_question_id uuid, p_kind text, p_prompt text, p_topic text,
  p_marks numeric, p_options jsonb, p_model_answer text, p_explanation text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  b public.question_banks;
  v_id uuid := p_question_id;
  v_options jsonb := coalesce(p_options, '[]');
  v_correct int;
  v_count int;
begin
  select * into b from public.question_banks where id = p_bank_id;
  if not found or not (app.has(b.institute_id, 'questions.manage')
      or b.subject_id = any ((select app.teaching_subjects('questions.manage'))::uuid[])) then
    perform app.fail('not_found');
  end if;
  if p_kind = 'true_false' then
    v_options := jsonb_build_array(
      jsonb_build_object('body', 'True', 'is_correct', coalesce((v_options -> 0 ->> 'is_correct')::boolean, false)),
      jsonb_build_object('body', 'False', 'is_correct', not coalesce((v_options -> 0 ->> 'is_correct')::boolean, false)));
  end if;
  select count(*), count(*) filter (where (o ->> 'is_correct')::boolean) into v_count, v_correct
    from jsonb_array_elements(v_options) o;
  if p_kind in ('single', 'multiple') and (v_count < 2 or v_count > 10) then
    perform app.fail('invalid_input', 'Give between 2 and 10 options');
  end if;
  if p_kind = 'single' and v_correct <> 1 then
    perform app.fail('invalid_input', 'Mark exactly one option as correct');
  end if;
  if p_kind = 'multiple' and v_correct = 0 then
    perform app.fail('invalid_input', 'Mark at least one option as correct');
  end if;
  if p_kind in ('short', 'long') then
    v_options := '[]';
  end if;

  if v_id is not null then
    perform 1 from public.questions where id = v_id and bank_id = b.id and archived_at is null for update;
    if not found then
      perform app.fail('not_found');
    end if;
    if exists (select 1 from public.exam_questions eq join public.exams x on x.id = eq.exam_id
               where eq.question_id = v_id and x.status <> 'draft') then
      update public.questions set archived_at = now() where id = v_id;
      v_id := null;
    end if;
  end if;
  if v_id is null then
    insert into public.questions (institute_id, bank_id, kind, prompt, topic, default_marks, supersedes_id)
      values (b.institute_id, b.id, p_kind, trim(p_prompt), nullif(trim(p_topic), ''), p_marks, p_question_id)
      returning id into v_id;
    if p_question_id is not null then
      update public.exam_questions eq set question_id = v_id from public.exams x
        where x.id = eq.exam_id and x.status = 'draft' and eq.question_id = p_question_id;
    end if;
  else
    update public.questions set kind = p_kind, prompt = trim(p_prompt), topic = nullif(trim(p_topic), ''),
      default_marks = p_marks where id = v_id;
    delete from public.question_answer_keys where question_id = v_id;
    delete from public.question_options where question_id = v_id;
  end if;
  insert into public.question_options (institute_id, question_id, body, position)
    select b.institute_id, v_id, trim(o ->> 'body'), n from jsonb_array_elements(v_options) with ordinality x(o, n);
  insert into public.question_answer_keys (institute_id, question_id, correct_option_ids, model_answer, explanation)
    values (b.institute_id, v_id, coalesce((select array_agg(q.id order by q.id) from public.question_options q
        join jsonb_array_elements(v_options) with ordinality x(o, n) on x.n = q.position
        where q.question_id = v_id and (x.o ->> 'is_correct')::boolean), '{}'),
      nullif(trim(p_model_answer), ''), nullif(trim(p_explanation), ''));
  return v_id;
exception when check_violation or not_null_violation then
  perform app.fail('invalid_input', 'Fill in the question, its marks and every option');
end $$;

create function public.archive_question(p_question_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v record;
begin
  select q.id, b.institute_id, b.subject_id into v from public.questions q
    join public.question_banks b on b.id = q.bank_id where q.id = p_question_id;
  if not found or not (app.has(v.institute_id, 'questions.manage')
      or v.subject_id = any ((select app.teaching_subjects('questions.manage'))::uuid[])) then
    perform app.fail('not_found');
  end if;
  if exists (select 1 from public.exam_questions eq join public.exams x on x.id = eq.exam_id
             where eq.question_id = v.id and x.status = 'draft') then
    perform app.fail('invalid_state', 'A draft exam uses this question. Remove it there first.');
  end if;
  update public.questions set archived_at = now() where id = v.id and archived_at is null;
end $$;

-- ---------------------------------------------------------------------------
-- Exam life cycle
-- ---------------------------------------------------------------------------

create function app.controlled_exam(p_exam_id uuid, p_permission text)
returns public.exams language plpgsql security definer set search_path = '' as $$
declare x public.exams;
begin
  if not app.controls_exam(p_exam_id, p_permission) then
    perform app.fail('not_found');
  end if;
  select * into x from public.exams where id = p_exam_id for update;
  return x;
end $$;

create function public.publish_exam(p_exam_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  x public.exams := app.controlled_exam(p_exam_id, 'exams.manage');
  v_total numeric;
begin
  if x.status <> 'draft' then
    perform app.fail('invalid_state', 'This exam is not a draft');
  end if;
  if x.closes_at <= now() then
    perform app.fail('invalid_state', 'The closing time has passed');
  end if;
  if not exists (select 1 from public.exam_batches where exam_id = x.id) then
    perform app.fail('invalid_state', 'Choose at least one batch');
  end if;
  select sum(marks) into v_total from public.exam_questions where exam_id = x.id;
  if v_total is null then
    perform app.fail('invalid_state', 'Add at least one question');
  end if;
  if x.pass_marks > v_total then
    perform app.fail('invalid_state', format('The pass marks are above the total of %s', v_total));
  end if;
  update public.exams set status = 'published' where id = x.id;
end $$;

create function public.extend_exam(p_exam_id uuid, p_closes_at timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
declare x public.exams := app.controlled_exam(p_exam_id, 'exams.manage');
begin
  if x.status <> 'published' or x.results_published_at is not null then
    perform app.fail('invalid_state', 'Only a published exam without results can be extended');
  end if;
  if p_closes_at is null or p_closes_at <= x.closes_at then
    perform app.fail('invalid_input', 'Choose a later closing time');
  end if;
  update public.exams set closes_at = p_closes_at where id = x.id;
  update public.exam_attempts
    set expires_at = least(started_at + make_interval(mins => x.duration_minutes), p_closes_at)
    where exam_id = x.id and status = 'in_progress' and expires_at > now();
end $$;

create function public.cancel_exam(p_exam_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare x public.exams := app.controlled_exam(p_exam_id, 'exams.manage');
begin
  if x.status = 'cancelled' or x.results_published_at is not null then
    perform app.fail('invalid_state', 'This exam can no longer be cancelled');
  end if;
  update public.exams set status = 'cancelled' where id = x.id;
end $$;

-- ---------------------------------------------------------------------------
-- Attempts
-- ---------------------------------------------------------------------------

-- Closes an attempt and marks everything that needs no person.
create function app.close_attempt(p_attempt uuid)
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
      or coalesce(trim(n.answer_text), '') = '')
    on conflict (answer_id) do nothing;
  update public.exam_attempts set submitted_at = least(now(), a.expires_at),
    status = case when exists (select 1 from public.exam_answers n where n.attempt_id = a.id
      and not exists (select 1 from public.exam_evaluations v where v.answer_id = n.id)) then 'submitted' else 'evaluated' end
    where id = a.id;
end $$;

create function app.close_expired_attempts()
returns integer language plpgsql security definer set search_path = '' as $$
declare v uuid; v_count int := 0;
begin
  for v in select id from public.exam_attempts where status = 'in_progress' and expires_at < now()
           for update skip locked loop
    perform app.close_attempt(v);
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;

create function public.start_exam_attempt(p_exam_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  x public.exams;
  v_enrollment uuid;
  a public.exam_attempts;
  v_count int;
begin
  select * into x from public.exams where id = p_exam_id and status = 'published';
  select e.id into v_enrollment from public.exam_batches b
    join public.enrollments e on e.batch_id = b.batch_id and e.status = 'active'
    join public.students s on s.id = e.student_id and s.user_id = auth.uid()
    where b.exam_id = x.id and s.id = any ((select app.family_students('exams.attempt'))::uuid[]) order by e.enrolled_on limit 1;
  if v_enrollment is null then
    perform app.fail('not_found');
  end if;
  -- One start at a time for each student, so attempts cannot be doubled.
  perform 1 from public.enrollments where id = v_enrollment for update;
  select * into a from public.exam_attempts
    where exam_id = x.id and enrollment_id = v_enrollment and status = 'in_progress';
  if found then
    if a.expires_at > now() then
      return a.id;
    end if;
    perform app.close_attempt(a.id);
  end if;
  if now() < x.opens_at then
    perform app.fail('window_closed', 'This exam has not opened yet');
  end if;
  if now() >= x.closes_at then
    perform app.fail('window_closed', 'This exam is closed');
  end if;
  select count(*) into v_count from public.exam_attempts where exam_id = x.id and enrollment_id = v_enrollment;
  if v_count >= x.max_attempts then
    perform app.fail('limit_exceeded', 'You have used every attempt');
  end if;
  insert into public.exam_attempts (institute_id, exam_id, enrollment_id, attempt_no, expires_at)
    values (x.institute_id, x.id, v_enrollment, v_count + 1,
      least(now() + make_interval(mins => x.duration_minutes), x.closes_at)) returning * into a;
  insert into public.exam_answers (institute_id, attempt_id, exam_question_id)
    select x.institute_id, a.id, id from public.exam_questions where exam_id = x.id;
  return a.id;
end $$;

create function app.own_attempt(p_attempt_id uuid)
returns public.exam_attempts language plpgsql stable security definer set search_path = '' as $$
declare a public.exam_attempts;
begin
  select * into a from public.exam_attempts t where t.id = p_attempt_id
    and exists (select 1 from public.enrollments e join public.students s on s.id = e.student_id
      where e.id = t.enrollment_id and s.user_id = auth.uid() and s.id = any ((select app.family_students('exams.attempt'))::uuid[]));
  if a.id is null then
    perform app.fail('not_found');
  end if;
  return a;
end $$;

-- The paper of a running attempt. Never contains a key.
create function public.get_attempt_paper(p_attempt_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare a public.exam_attempts := app.own_attempt(p_attempt_id);
begin
  if a.status <> 'in_progress' or now() > a.expires_at then
    perform app.fail('window_closed', 'This attempt is closed');
  end if;
  return (select jsonb_build_object('attempt_id', a.id, 'title', x.title, 'instructions', x.instructions,
      'server_time', now(), 'expires_at', a.expires_at,
      'questions', (select jsonb_agg(jsonb_build_object(
          'exam_question_id', eq.id, 'kind', q.kind, 'prompt', q.prompt, 'marks', eq.marks,
          'negative_marks', eq.negative_marks, 'selected_option_ids', n.selected_option_ids, 'answer_text', n.answer_text,
          'options', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'body', o.body) order by o.position), '[]')
            from public.question_options o where o.question_id = q.id)) order by eq.position, eq.id)
        from public.exam_questions eq join public.questions q on q.id = eq.question_id
        join public.exam_answers n on n.exam_question_id = eq.id and n.attempt_id = a.id
        where eq.exam_id = x.id))
    from public.exams x where x.id = a.exam_id and x.status = 'published');
end $$;

create function public.save_exam_answer(p_attempt_id uuid, p_exam_question_id uuid, p_selected_option_ids uuid[],
  p_answer_text text)
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare
  a public.exam_attempts := app.own_attempt(p_attempt_id);
  q public.questions;
  v_selected uuid[] := coalesce((select array_agg(distinct o) from unnest(p_selected_option_ids) o), '{}');
begin
  -- Waits for a closing attempt, and keeps it from closing during this save.
  select * into a from public.exam_attempts where id = a.id for update;
  if a.status <> 'in_progress' or now() > a.expires_at
     or not exists (select 1 from public.exams where id = a.exam_id and status = 'published') then
    perform app.fail('window_closed', 'The time for this exam is over');
  end if;
  select qu.* into q from public.exam_questions eq join public.questions qu on qu.id = eq.question_id
    where eq.id = p_exam_question_id and eq.exam_id = a.exam_id;
  if not found then
    perform app.fail('not_found');
  end if;
  if exists (select 1 from unnest(v_selected) o where o not in
      (select id from public.question_options where question_id = q.id))
     or (q.kind in ('single', 'true_false') and cardinality(v_selected) > 1) then
    perform app.fail('invalid_input');
  end if;
  update public.exam_answers set selected_option_ids = v_selected,
    answer_text = case when q.kind in ('short', 'long') then p_answer_text end, saved_at = now()
    where attempt_id = a.id and exam_question_id = p_exam_question_id;
  return now();
exception when check_violation then
  perform app.fail('invalid_input', 'The answer is too long');
end $$;

create function public.submit_exam_attempt(p_attempt_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare a public.exam_attempts := app.own_attempt(p_attempt_id);
begin
  perform app.close_attempt(a.id);
end $$;

-- ---------------------------------------------------------------------------
-- Evaluation and results
-- ---------------------------------------------------------------------------

create function public.evaluate_answer(p_answer_id uuid, p_marks numeric, p_feedback text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v record;
begin
  select n.id, n.institute_id, n.attempt_id, eq.marks, eq.negative_marks, a.status, x.results_published_at into v
    from public.exam_answers n join public.exam_questions eq on eq.id = n.exam_question_id
    join public.exam_attempts a on a.id = n.attempt_id join public.exams x on x.id = a.exam_id
    where n.id = p_answer_id for update of a, x;
  if not found or not v.attempt_id = any ((select app.staff_attempts('exams.evaluate'))::uuid[]) then
    perform app.fail('not_found');
  end if;
  if v.status = 'in_progress' then
    perform app.fail('invalid_state', 'The student is still writing');
  end if;
  if v.results_published_at is not null then
    perform app.fail('invalid_state', 'The results are published. Reopen them first.');
  end if;
  if p_marks is null or p_marks > v.marks or p_marks < -v.negative_marks then
    perform app.fail('invalid_input', format('Marks must be between %s and %s', -v.negative_marks, v.marks));
  end if;
  insert into public.exam_evaluations (answer_id, institute_id, marks, feedback, evaluated_by)
    values (v.id, v.institute_id, p_marks, nullif(trim(p_feedback), ''), auth.uid())
    on conflict (answer_id) do update set marks = excluded.marks, feedback = excluded.feedback,
      evaluated_by = excluded.evaluated_by, is_auto = false;
  if not exists (select 1 from public.exam_answers n where n.attempt_id = v.attempt_id
      and not exists (select 1 from public.exam_evaluations e where e.answer_id = n.id)) then
    update public.exam_attempts set status = 'evaluated' where id = v.attempt_id;
  end if;
end $$;

-- Takes the best attempt of each student.
create function public.publish_results(p_exam_id uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  x public.exams := app.controlled_exam(p_exam_id, 'results.publish');
  v uuid;
  v_max numeric;
  v_count int;
begin
  if x.status <> 'published' then
    perform app.fail('invalid_state', 'This exam is not published');
  end if;
  if x.results_published_at is not null then
    perform app.fail('invalid_state', 'The results are already published');
  end if;
  if now() < x.closes_at then
    perform app.fail('invalid_state', 'Wait until the exam closes');
  end if;
  for v in select id from public.exam_attempts where exam_id = x.id and status = 'in_progress' loop
    perform app.close_attempt(v);
  end loop;
  if exists (select 1 from public.exam_attempts where exam_id = x.id and status <> 'evaluated') then
    perform app.fail('invalid_state', 'Some answers have no marks yet');
  end if;
  select sum(marks) into v_max from public.exam_questions where exam_id = x.id;
  insert into public.exam_results (institute_id, exam_id, enrollment_id, attempt_id, total_marks, max_marks, is_passed)
    select distinct on (s.enrollment_id) x.institute_id, x.id, s.enrollment_id, s.id, s.total, v_max, s.total >= x.pass_marks
    from (select a.id, a.enrollment_id, a.attempt_no, greatest(0, sum(e.marks)) as total
      from public.exam_attempts a join public.exam_answers n on n.attempt_id = a.id
      join public.exam_evaluations e on e.answer_id = n.id
      where a.exam_id = x.id group by a.id) s
    order by s.enrollment_id, s.total desc, s.attempt_no;
  get diagnostics v_count = row_count;
  update public.exams set results_published_at = now() where id = x.id;
  return v_count;
end $$;

create function public.reopen_results(p_exam_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare x public.exams := app.controlled_exam(p_exam_id, 'results.publish');
begin
  if x.results_published_at is null then
    perform app.fail('invalid_state', 'The results are not published');
  end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then
    perform app.fail('invalid_input', 'Give a reason');
  end if;
  perform app.log(x.institute_id, 'reopen_results', 'exams', x.id::text, null, jsonb_build_object('reason', trim(p_reason)));
  delete from public.exam_results where exam_id = x.id;
  update public.exams set results_published_at = null where id = x.id;
end $$;

-- A student's own marked paper, once the results are out.
create function public.get_attempt_review(p_attempt_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare a public.exam_attempts := app.own_attempt(p_attempt_id);
begin
  if not exists (select 1 from public.exams where id = a.exam_id and results_published_at is not null) then
    perform app.fail('not_permitted', 'The results are not published yet');
  end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('kind', q.kind, 'prompt', q.prompt, 'max_marks', eq.marks,
      'marks', e.marks, 'feedback', e.feedback, 'answer_text', n.answer_text, 'model_answer', k.model_answer,
      'explanation', k.explanation,
      'options', (select coalesce(jsonb_agg(jsonb_build_object('body', o.body,
          'is_selected', o.id = any (n.selected_option_ids), 'is_correct', o.id = any (k.correct_option_ids))
          order by o.position), '[]') from public.question_options o where o.question_id = q.id))
      order by eq.position, eq.id), '[]')
    from public.exam_answers n join public.exam_questions eq on eq.id = n.exam_question_id
    join public.questions q on q.id = eq.question_id
    join public.question_answer_keys k on k.question_id = q.id
    left join public.exam_evaluations e on e.answer_id = n.id where n.attempt_id = a.id);
end $$;

grant execute on function app.teaching_subjects(text), app.staff_exams(text), app.staff_attempts(text),
  app.controls_exam(uuid, text), app.family_exams() to authenticated;
grant execute on function public.save_question(uuid, uuid, text, text, text, numeric, jsonb, text, text),
  public.archive_question(uuid), public.publish_exam(uuid), public.extend_exam(uuid, timestamptz),
  public.cancel_exam(uuid), public.start_exam_attempt(uuid), public.get_attempt_paper(uuid),
  public.save_exam_answer(uuid, uuid, uuid[], text), public.submit_exam_attempt(uuid),
  public.evaluate_answer(uuid, numeric, text), public.publish_results(uuid), public.reopen_results(uuid, text),
  public.get_attempt_review(uuid) to authenticated;

create extension if not exists pg_cron;
select cron.schedule('close-expired-attempts', '* * * * *', 'select app.close_expired_attempts()');
