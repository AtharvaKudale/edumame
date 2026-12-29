-- Difficulty and pictures for questions, import, automatic choice of questions, shuffling and timed sections.
alter table public.questions
  add column difficulty text not null default 'medium' check (difficulty in ('easy', 'medium', 'hard')),
  add column image_path text check (image_path like institute_id || '/' || bank_id || '/%');
create index on public.questions (bank_id, difficulty) where archived_at is null;

alter table public.exams
  add column shuffle_questions boolean not null default false,
  add column shuffle_options boolean not null default false;
grant insert (shuffle_questions, shuffle_options), update (shuffle_questions, shuffle_options) on public.exams to authenticated;

-- Sections with minutes run one after the other. Each opens when the one before it ends.
create table public.exam_sections (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  exam_id uuid not null,
  title text not null check (length(trim(title)) between 1 and 100),
  position smallint not null check (position between 1 and 100),
  minutes integer check (minutes between 1 and 600),
  unique (exam_id, id),
  unique (exam_id, position),
  foreign key (institute_id, exam_id) references public.exams (institute_id, id)
);
alter table public.exam_questions add column section_id uuid,
  add foreign key (exam_id, section_id) references public.exam_sections (exam_id, id) on delete set null (section_id);
create index on public.exam_questions (section_id);
grant insert (section_id), update (section_id) on public.exam_questions to authenticated;

create trigger lock_parts before insert or update or delete on public.exam_sections
  for each row execute function app.lock_exam_parts();
select app.setup_table('exam_sections', true);
create policy "Read exam sections" on public.exam_sections for select to authenticated
  using (exam_id = any ((select app.staff_exams('exams.manage'))::uuid[]));
create policy "Write exam sections" on public.exam_sections for insert to authenticated
  with check (app.controls_exam(exam_id, 'exams.manage'));
create policy "Edit exam sections" on public.exam_sections for update to authenticated
  using (app.controls_exam(exam_id, 'exams.manage')) with check (app.controls_exam(exam_id, 'exams.manage'));
create policy "Remove exam sections" on public.exam_sections for delete to authenticated
  using (app.controls_exam(exam_id, 'exams.manage'));
grant select, delete, insert (institute_id, exam_id, title, position, minutes), update (title, position, minutes)
  on public.exam_sections to authenticated;

-- ---------------------------------------------------------------------------
-- Question bank
-- ---------------------------------------------------------------------------

-- As before, with a difficulty and a picture. p_image_path: null keeps the picture, '' removes it.
drop function public.save_question(uuid, uuid, text, text, text, numeric, jsonb, text, text);
create function public.save_question(p_bank_id uuid, p_question_id uuid, p_kind text, p_prompt text, p_topic text,
  p_marks numeric, p_options jsonb, p_model_answer text, p_explanation text, p_difficulty text default null,
  p_image_path text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  b public.question_banks;
  old public.questions;
  v_id uuid := p_question_id;
  v_options jsonb := coalesce(p_options, '[]');
  v_correct int;
  v_count int;
  v_image text;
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
    select * into old from public.questions where id = v_id and bank_id = b.id and archived_at is null for update;
    if not found then
      perform app.fail('not_found');
    end if;
  end if;
  v_image := case when p_image_path is null then old.image_path else nullif(p_image_path, '') end;
  if v_image is distinct from old.image_path and v_image is not null and not exists (
      select 1 from storage.objects where bucket_id = 'questions' and name = v_image) then
    perform app.fail('invalid_input', 'The picture was not uploaded');
  end if;
  if v_id is not null and exists (select 1 from public.exam_questions eq join public.exams x on x.id = eq.exam_id
      where eq.question_id = v_id and x.status <> 'draft') then
    update public.questions set archived_at = now() where id = v_id;
    v_id := null;
  end if;
  if v_id is null then
    insert into public.questions (institute_id, bank_id, kind, prompt, topic, default_marks, supersedes_id, difficulty, image_path)
      values (b.institute_id, b.id, p_kind, trim(p_prompt), nullif(trim(p_topic), ''), p_marks, p_question_id,
        coalesce(p_difficulty, old.difficulty, 'medium'), v_image) returning id into v_id;
    if p_question_id is not null then
      update public.exam_questions eq set question_id = v_id from public.exams x
        where x.id = eq.exam_id and x.status = 'draft' and eq.question_id = p_question_id;
    end if;
  else
    update public.questions set kind = p_kind, prompt = trim(p_prompt), topic = nullif(trim(p_topic), ''),
      default_marks = p_marks, difficulty = coalesce(p_difficulty, difficulty), image_path = v_image where id = v_id;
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

-- Saves every question of a list, or none of them.
create function public.import_questions(p_bank_id uuid, p_questions jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  q jsonb;
  v_number int := 0;
  v_detail text;
  v_code text;
begin
  if jsonb_typeof(p_questions) is distinct from 'array' or jsonb_array_length(p_questions) not between 1 and 200 then
    perform app.fail('invalid_input', 'Import between 1 and 200 questions at a time');
  end if;
  for q in select * from jsonb_array_elements(p_questions) loop
    v_number := v_number + 1;
    begin
      perform public.save_question(p_bank_id, null, q ->> 'kind', q ->> 'prompt', q ->> 'topic', (q ->> 'marks')::numeric,
        q -> 'options', q ->> 'model_answer', q ->> 'explanation', q ->> 'difficulty');
    exception when raise_exception then
      get stacked diagnostics v_code = message_text, v_detail = pg_exception_detail;
      if v_code = 'invalid_input' then
        perform app.fail('invalid_input', format('Question %s: %s', v_number, v_detail));
      end if;
      raise;
    end;
  end loop;
  return v_number;
end $$;

-- Adds a random choice of questions that the exam does not have yet.
create function public.pick_questions(p_exam_id uuid, p_count int, p_negative_marks numeric, p_bank_id uuid default null,
  p_topic text default null, p_difficulty text default null, p_kind text default null, p_section_id uuid default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  x public.exams := app.controlled_exam(p_exam_id, 'exams.manage');
  v_ids uuid[];
begin
  if x.status <> 'draft' then
    perform app.fail('invalid_state', 'Only a draft exam can change');
  end if;
  if p_count is null or p_count not between 1 and 200 then
    perform app.fail('invalid_input', 'Choose between 1 and 200 questions');
  end if;
  select array_agg(id) into v_ids from (
    select q.id from public.questions q join public.question_banks b on b.id = q.bank_id
    where b.subject_id = x.subject_id and b.institute_id = x.institute_id and q.archived_at is null
      and (p_bank_id is null or b.id = p_bank_id)
      and (nullif(trim(p_topic), '') is null or lower(q.topic) = lower(trim(p_topic)))
      and (p_difficulty is null or q.difficulty = p_difficulty) and (p_kind is null or q.kind = p_kind)
      and not exists (select 1 from public.exam_questions eq where eq.exam_id = x.id and eq.question_id = q.id)
    order by random() limit p_count) s;
  if coalesce(cardinality(v_ids), 0) < p_count then
    perform app.fail('invalid_input', format('Only %s more questions fit this choice', coalesce(cardinality(v_ids), 0)));
  end if;
  insert into public.exam_questions (institute_id, exam_id, question_id, position, marks, negative_marks, section_id)
    select x.institute_id, x.id, q.id,
      (select coalesce(max(position), 0) from public.exam_questions where exam_id = x.id) + row_number() over (order by random()),
      q.default_marks, least(coalesce(p_negative_marks, 0), q.default_marks), p_section_id
    from public.questions q where q.id = any (v_ids);
  return p_count;
exception when check_violation or foreign_key_violation then
  perform app.fail('invalid_input');
end $$;

-- ---------------------------------------------------------------------------
-- Exam
-- ---------------------------------------------------------------------------

create or replace function public.publish_exam(p_exam_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  x public.exams := app.controlled_exam(p_exam_id, 'exams.manage');
  v_total numeric;
  s record;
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
  select count(*) as sections, count(minutes) as timed, sum(minutes) as minutes into s
    from public.exam_sections where exam_id = x.id;
  if s.sections > 0 then
    if exists (select 1 from public.exam_questions where exam_id = x.id and section_id is null) then
      perform app.fail('invalid_state', 'Put every question into a section');
    end if;
    if exists (select 1 from public.exam_sections c where c.exam_id = x.id
        and not exists (select 1 from public.exam_questions q where q.section_id = c.id)) then
      perform app.fail('invalid_state', 'A section has no questions');
    end if;
    if s.timed not in (0, s.sections) then
      perform app.fail('invalid_state', 'Give minutes to every section or to none');
    end if;
    if s.timed > 0 and s.minutes <> x.duration_minutes then
      perform app.fail('invalid_state', format('The sections take %s minutes and the exam %s. Make them equal.',
        s.minutes, x.duration_minutes));
    end if;
  end if;
  update public.exams set status = 'published' where id = x.id;
end $$;

-- When each timed section of an attempt opens and closes. Empty for an exam without timed sections.
create function app.section_windows(p_attempt uuid)
returns table (section_id uuid, title text, number bigint, sections bigint, starts_at timestamptz, ends_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select s.id, s.title, row_number() over (order by s.position), count(*) over (),
    a.started_at + make_interval(mins => (coalesce(sum(s.minutes) over w, 0) - s.minutes)::int),
    least(a.started_at + make_interval(mins => (sum(s.minutes) over w)::int), a.expires_at)
  from public.exam_attempts a join public.exam_sections s on s.exam_id = a.exam_id and s.minutes is not null
  where a.id = p_attempt window w as (order by s.position)
$$;

-- As before, with pictures, sections and the order of this attempt. In an exam with timed sections it
-- holds the questions of the open section only.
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
          'negative_marks', eq.negative_marks, 'selected_option_ids', n.selected_option_ids, 'answer_text', n.answer_text,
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

create or replace function public.save_exam_answer(p_attempt_id uuid, p_exam_question_id uuid, p_selected_option_ids uuid[],
  p_answer_text text)
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare
  a public.exam_attempts := app.own_attempt(p_attempt_id);
  q public.questions;
  v_section uuid;
  v_selected uuid[] := coalesce((select array_agg(distinct o) from unnest(p_selected_option_ids) o), '{}');
begin
  -- Waits for a closing attempt, and keeps it from closing during this save.
  select * into a from public.exam_attempts where id = a.id for update;
  if a.status <> 'in_progress' or now() > a.expires_at
     or not exists (select 1 from public.exams where id = a.exam_id and status = 'published') then
    perform app.fail('window_closed', 'The time for this exam is over');
  end if;
  select eq.section_id into v_section from public.exam_questions eq where eq.id = p_exam_question_id and eq.exam_id = a.exam_id;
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

-- As before, with pictures, in the order that the student saw.
create or replace function public.get_attempt_review(p_attempt_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare a public.exam_attempts := app.own_attempt(p_attempt_id);
begin
  if not exists (select 1 from public.exams where id = a.exam_id and results_published_at is not null) then
    perform app.fail('not_permitted', 'The results are not published yet');
  end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('kind', q.kind, 'prompt', q.prompt, 'max_marks', eq.marks,
      'image_question_id', case when q.image_path is not null then q.id end,
      'marks', e.marks, 'feedback', e.feedback, 'answer_text', n.answer_text, 'model_answer', k.model_answer,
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
-- Pictures
-- ---------------------------------------------------------------------------

-- Staff who manage the bank or mark an attempt with the question, and the student while the question
-- is open or once the results are out. Null for everybody else.
create function public.question_image(p_question_id uuid)
returns text language sql stable security definer set search_path = '' as $$
  select q.image_path from public.questions q join public.question_banks b on b.id = q.bank_id
  where q.id = p_question_id and (
    b.institute_id = any ((select app.granted('questions.manage'))::uuid[])
    or b.subject_id = any ((select app.teaching_subjects('questions.manage'))::uuid[])
    or exists (select 1 from public.exam_questions eq
      join public.exams x on x.id = eq.exam_id
      join public.exam_attempts a on a.exam_id = x.id
      where eq.question_id = q.id and (
        a.id = any ((select app.staff_attempts('exams.evaluate'))::uuid[])
        or (a.enrollment_id = any ((select app.family_enrollments('exams.attempt'))::uuid[]) and (
          x.results_published_at is not null
          or (x.status = 'published' and a.status = 'in_progress' and now() <= a.expires_at
            and not exists (select 1 from app.section_windows(a.id) w
              where w.section_id = eq.section_id and (now() < w.starts_at or now() >= w.ends_at))))))))
$$;
create function app.can_read_question_file(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.questions q where q.image_path = p_name and public.question_image(q.id) is not null)
$$;
create index on public.questions (image_path) where image_path is not null;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('questions', 'questions', false, 5242880, array['image/png', 'image/jpeg', 'image/webp']);
create policy "Read question pictures" on storage.objects for select to authenticated
  using (bucket_id = 'questions' and app.can_read_question_file(name));
create policy "Upload question pictures" on storage.objects for insert to authenticated
  with check (bucket_id = 'questions' and exists (select 1 from public.question_banks b
    where b.id = app.path_uuid(objects.name, 2) and b.institute_id = app.path_uuid(objects.name, 1)));

revoke execute on function app.section_windows(uuid), app.can_read_question_file(text),
  public.save_question(uuid, uuid, text, text, text, numeric, jsonb, text, text, text, text),
  public.import_questions(uuid, jsonb), public.pick_questions(uuid, int, numeric, uuid, text, text, text, uuid),
  public.question_image(uuid) from public, anon;
grant execute on function app.can_read_question_file(text),
  public.save_question(uuid, uuid, text, text, text, numeric, jsonb, text, text, text, text),
  public.import_questions(uuid, jsonb), public.pick_questions(uuid, int, numeric, uuid, text, text, text, uuid),
  public.question_image(uuid) to authenticated;
