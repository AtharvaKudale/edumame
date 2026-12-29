-- Rank and percentile, topics to work on, study planner, current affairs, badges and leaderboards.
insert into public.permissions (key, description) values
  ('planner.read', 'View a study plan'),
  ('planner.write', 'Write the own study plan'),
  ('current_affairs.read', 'Read current affairs'),
  ('current_affairs.manage', 'Write current affairs'),
  ('leaderboards.read', 'View badges and leaderboards');
insert into public.role_permissions (role_key, permission_key, scope) values
  ('student', 'planner.read', 'own'), ('student', 'planner.write', 'own'), ('parent', 'planner.read', 'linked'),
  ('administrator', 'current_affairs.read', 'institute'), ('administrator', 'current_affairs.manage', 'institute'),
  ('teacher', 'current_affairs.read', 'institute'), ('teacher', 'current_affairs.manage', 'institute'),
  ('student', 'current_affairs.read', 'institute'), ('parent', 'current_affairs.read', 'institute'),
  ('administrator', 'leaderboards.read', 'institute'), ('teacher', 'leaderboards.read', 'assigned'),
  ('student', 'leaderboards.read', 'own'), ('parent', 'leaderboards.read', 'linked');

-- ---------------------------------------------------------------------------
-- Rank and percentile
-- ---------------------------------------------------------------------------

-- Percentile: how many of 100 students have the same or fewer marks. Equal marks share a rank.
alter table public.exam_results
  add column rank integer check (rank > 0),
  add column batch_rank integer check (batch_rank > 0),
  add column students integer check (students > 0),
  add column percentile numeric(5, 2) check (percentile between 0 and 100);

create function app.rank_results(p_exam uuid)
returns void language sql security definer set search_path = '' as $$
  update public.exam_results r set rank = s.rank, batch_rank = s.batch_rank, students = s.students, percentile = s.percentile
  from (
    select x.id, rank() over (order by x.total_marks desc) as rank,
      rank() over (partition by e.batch_id order by x.total_marks desc) as batch_rank, count(*) over () as students,
      round(100 * (cume_dist() over (order by x.total_marks))::numeric, 2) as percentile
    from public.exam_results x join public.enrollments e on e.id = x.enrollment_id where x.exam_id = p_exam) s
  where r.id = s.id
$$;
select app.rank_results(id) from public.exams where results_published_at is not null;

-- ---------------------------------------------------------------------------
-- Badges
-- ---------------------------------------------------------------------------

-- Earned from records only. The period is an exam or a month, so nobody earns a badge twice.
create table public.student_badges (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  student_id uuid not null,
  kind text not null check (kind in ('top_three', 'full_marks', 'attendance', 'on_time')),
  period text not null,
  detail text not null check (length(detail) <= 200),
  earned_at timestamptz not null default now(),
  unique (student_id, kind, period),
  foreign key (institute_id, student_id) references public.students (institute_id, id)
);
select app.setup_table('student_badges');
create policy "Read badges" on public.student_badges for select to authenticated
  using (institute_id = any ((select app.granted('leaderboards.read'))::uuid[])
    or student_id = any ((select app.scope_students('leaderboards.read'))::uuid[]));
grant select on public.student_badges to authenticated;

create function app.notify_badge() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform app.notify(new.institute_id, app.family_accounts(array(select id from public.enrollments where student_id = new.student_id)),
    'result', 'New badge', new.detail, '/leaderboard', 'badge:' || new.id);
  return new;
end $$;
create trigger notify_badge after insert on public.student_badges for each row execute function app.notify_badge();

-- A place among the first three counts in an exam with at least five students.
create function app.award_exam_badges(p_exam uuid)
returns void language sql security definer set search_path = '' as $$
  insert into public.student_badges (institute_id, student_id, kind, period, detail)
  select r.institute_id, e.student_id, k.kind, x.id::text,
    left(case k.kind when 'full_marks' then 'Full marks in ' else 'Rank ' || r.rank || ' in ' end || x.title, 200)
  from public.exam_results r join public.exams x on x.id = r.exam_id
  join public.enrollments e on e.id = r.enrollment_id
  cross join (values ('full_marks'), ('top_three')) k(kind)
  where r.exam_id = p_exam and case k.kind when 'full_marks' then r.total_marks = r.max_marks
    else r.rank <= 3 and r.students >= 5 and r.total_marks > 0 end
  on conflict do nothing
$$;

-- For the month before today: 95% attendance in at least 10 classes, and at least 3 assignments, all handed in on time.
create function app.award_month_badges(p_day date default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  i record;
  v_from date;
  v_new int;
  v_count int := 0;
begin
  for i in select institute_id, time_zone from public.institute_settings loop
    v_from := date_trunc('month', coalesce(p_day, app.today(i.institute_id)) - interval '1 month')::date;
    insert into public.student_badges (institute_id, student_id, kind, period, detail)
      select i.institute_id, s.student_id, s.kind, to_char(v_from, 'YYYY-MM'), s.detail || trim(to_char(v_from, 'Month')) || to_char(v_from, ' YYYY')
      from (
        select e.student_id, 'attendance' as kind, 'Attendance of 95% or more in ' as detail
        from public.attendance_records r join public.attendance_sessions c on c.id = r.session_id and c.status = 'submitted'
        join public.enrollments e on e.id = r.enrollment_id
        where c.institute_id = i.institute_id and c.held_on >= v_from and c.held_on < v_from + interval '1 month' and r.status <> 'excused'
        group by e.student_id having count(*) >= 10 and avg((r.status in ('present', 'late'))::int) >= 0.95
        union all
        select e.student_id, 'on_time', 'All work handed in on time in '
        from public.assignments a join public.enrollments e on e.batch_id = a.batch_id and e.status = 'active'
        where a.institute_id = i.institute_id and a.published_at is not null
          and (a.due_at at time zone i.time_zone)::date >= greatest(v_from, e.enrolled_on)
          and (a.due_at at time zone i.time_zone)::date < v_from + interval '1 month'
        group by e.student_id having count(*) >= 3 and bool_and(exists (select 1 from public.assignment_submissions w
          where w.assignment_id = a.id and w.enrollment_id = e.id and not w.is_late))) s
      on conflict do nothing;
    get diagnostics v_new = row_count;
    v_count := v_count + v_new;
  end loop;
  return v_count;
end $$;
select cron.schedule('month-badges', '45 2 * * *', 'select app.award_month_badges()');

-- As before, with ranks and badges.
create or replace function public.publish_results(p_exam_id uuid)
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
  perform app.rank_results(x.id);
  update public.exams set results_published_at = now() where id = x.id;
  perform app.award_exam_badges(x.id);
  return v_count;
end $$;

create or replace function public.reopen_results(p_exam_id uuid, p_reason text)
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
  delete from public.student_badges where kind in ('top_three', 'full_marks') and period = x.id::text;
  update public.exams set results_published_at = null where id = x.id;
end $$;

-- ---------------------------------------------------------------------------
-- Topics
-- ---------------------------------------------------------------------------

-- Marks of a student by topic, from the published results.
create function public.student_topics(p_student_id uuid)
returns table (subject_name text, topic text, questions bigint, marks numeric, max_marks numeric, percentage numeric)
language sql stable security definer set search_path = '' as $$
  select b.name, coalesce(min(q.topic collate "C"), 'Other'), count(*), sum(v.marks), sum(eq.marks),
    round(greatest(0, 100 * sum(v.marks) / sum(eq.marks)), 1)
  from public.exam_results r join public.enrollments e on e.id = r.enrollment_id
  join public.exams x on x.id = r.exam_id join public.subjects b on b.id = x.subject_id
  join public.exam_answers n on n.attempt_id = r.attempt_id join public.exam_evaluations v on v.answer_id = n.id
  join public.exam_questions eq on eq.id = n.exam_question_id join public.questions q on q.id = eq.question_id
  where e.student_id = p_student_id and (r.attempt_id = any ((select app.staff_attempts('results.read'))::uuid[])
    or r.enrollment_id = any ((select app.family_enrollments('results.read'))::uuid[]))
  group by b.id, b.name, lower(q.topic)
  order by 6, b.name, 2
$$;

-- How the students did in each question of an exam with published results. For the people who set it.
create function public.exam_question_analysis(p_exam_id uuid)
returns table (number bigint, prompt text, topic text, difficulty text, students bigint, answered bigint, full_marks bigint,
  percentage numeric)
language sql stable security definer set search_path = '' as $$
  select o.number, q.prompt, q.topic, q.difficulty, count(*),
    count(*) filter (where n.selected_option_ids <> '{}' or coalesce(trim(n.answer_text), '') <> '' or n.file_path is not null
      or (x.is_on_paper and q.kind in ('short', 'long'))),
    count(*) filter (where v.marks = eq.marks), round(greatest(0, 100 * sum(v.marks) / sum(eq.marks)), 1)
  from public.exams x join public.exam_results r on r.exam_id = x.id
  join public.exam_answers n on n.attempt_id = r.attempt_id join public.exam_evaluations v on v.answer_id = n.id
  join public.exam_questions eq on eq.id = n.exam_question_id join public.questions q on q.id = eq.question_id
  join app.paper_order(p_exam_id) o on o.exam_question_id = eq.id
  where x.id = p_exam_id and x.id = any ((select app.staff_exams('exams.manage'))::uuid[])
    and r.attempt_id = any ((select app.staff_attempts('results.read'))::uuid[])
  group by o.number, q.id order by o.number
$$;

-- ---------------------------------------------------------------------------
-- Leaderboard
-- ---------------------------------------------------------------------------

alter table public.institute_settings add column show_leaderboard boolean not null default true;
grant update (show_leaderboard) on public.institute_settings to authenticated;

-- Points out of 100 for one month: exams 60, attendance 20, work handed in on time 20. A part without any record
-- in the batch is left out and the others count for more. Families see the first ten and their own place,
-- and of other students only the points.
create function public.leaderboard(p_batch_id uuid, p_month date)
returns table (place bigint, student_id uuid, student_name text, points numeric, exams numeric, attendance numeric,
  on_time numeric, is_own boolean)
language plpgsql stable security definer set search_path = '' as $$
declare
  b public.batches;
  v_zone text;
  v_from date := date_trunc('month', p_month)::date;
  v_to date := (date_trunc('month', p_month) + interval '1 month')::date;
  v_own uuid[] := app.family_students('leaderboards.read');
  v_is_staff boolean;
  v_is_shown boolean;
begin
  select * into b from public.batches where id = p_batch_id;
  v_is_staff := coalesce(app.has(b.institute_id, 'leaderboards.read')
    or exists (select 1 from app.teaching() t where t.batch_id = b.id
      and t.institute_id = any (app.granted('leaderboards.read', 'assigned'))), false);
  select time_zone, show_leaderboard into v_zone, v_is_shown from public.institute_settings where institute_id = b.institute_id;
  if b.id is null or p_month is null or not (v_is_staff or b.id = any (app.family_batches('leaderboards.read'))) then
    perform app.fail('not_found');
  end if;
  if not v_is_staff and not v_is_shown then
    return;
  end if;
  return query
  with members as (
    select e.id, e.student_id, s.full_name from public.enrollments e join public.students s on s.id = e.student_id
    where e.batch_id = b.id and e.status = 'active'
  ), held as (
    select x.id from public.exams x join public.exam_batches t on t.exam_id = x.id and t.batch_id = b.id
    where (x.results_published_at at time zone v_zone)::date >= v_from and (x.results_published_at at time zone v_zone)::date < v_to
  ), due as (
    select a.id from public.assignments a where a.batch_id = b.id and a.published_at is not null and a.due_at < now()
      and (a.due_at at time zone v_zone)::date >= v_from and (a.due_at at time zone v_zone)::date < v_to
  ), parts as (
    select m.*,
      (select 100 * sum(coalesce(r.total_marks / r.max_marks, 0)) / nullif(count(*), 0) from held h
        left join public.exam_results r on r.exam_id = h.id and r.enrollment_id = m.id) as exam_part,
      (select 100 * avg((r.status in ('present', 'late'))::int) from public.attendance_records r
        join public.attendance_sessions c on c.id = r.session_id and c.status = 'submitted'
        where r.enrollment_id = m.id and r.status <> 'excused' and c.held_on >= v_from and c.held_on < v_to) as attendance_part,
      (select 100.0 * count(*) filter (where exists (select 1 from public.assignment_submissions w
          where w.assignment_id = d.id and w.enrollment_id = m.id and not w.is_late)) / nullif(count(*), 0) from due d) as time_part
    from members m
  ), weights as (
    select 60 * (count(exam_part) > 0)::int as w1, 20 * (count(attendance_part) > 0)::int as w2, 20 * (count(time_part) > 0)::int as w3
    from parts
  ), scored as (
    select p.*, round((w1 * coalesce(exam_part, 0) + w2 * coalesce(attendance_part, 0) + w3 * coalesce(time_part, 0))
      / nullif(w1 + w2 + w3, 0), 1) as score from parts p, weights
  ), ranked as (
    select rank() over (order by s.score desc) as place, s.* from scored s where s.score is not null
  )
  select r.place, r.student_id, r.full_name, r.score,
    case when v_is_staff or r.student_id = any (v_own) then round(r.exam_part, 1) end,
    case when v_is_staff or r.student_id = any (v_own) then round(r.attendance_part, 1) end,
    case when v_is_staff or r.student_id = any (v_own) then round(r.time_part, 1) end, r.student_id = any (v_own)
  from ranked r where v_is_staff or r.place <= 10 or r.student_id = any (v_own) order by r.place, r.full_name;
end $$;

-- ---------------------------------------------------------------------------
-- Study planner
-- ---------------------------------------------------------------------------

create table public.study_tasks (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  student_id uuid not null,
  subject_id uuid,
  title text not null check (length(trim(title)) between 1 and 150),
  planned_on date not null,
  minutes smallint check (minutes between 5 and 720),
  done_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (institute_id, student_id) references public.students (institute_id, id),
  foreign key (institute_id, subject_id) references public.subjects (institute_id, id)
);
create index on public.study_tasks (student_id, planned_on);
select app.setup_table('study_tasks');
create policy "Read plan" on public.study_tasks for select to authenticated
  using (student_id = any ((select app.family_students('planner.read'))::uuid[]));
create policy "Write plan" on public.study_tasks for insert to authenticated
  with check (student_id = any ((select app.family_students('planner.write'))::uuid[]));
create policy "Edit plan" on public.study_tasks for update to authenticated
  using (student_id = any ((select app.family_students('planner.write'))::uuid[]))
  with check (student_id = any ((select app.family_students('planner.write'))::uuid[]));
create policy "Remove plan" on public.study_tasks for delete to authenticated
  using (student_id = any ((select app.family_students('planner.write'))::uuid[]));
grant select, delete, insert (institute_id, student_id, subject_id, title, planned_on, minutes),
  update (subject_id, title, planned_on, minutes, done_at) on public.study_tasks to authenticated;

-- ---------------------------------------------------------------------------
-- Current affairs
-- ---------------------------------------------------------------------------

create table public.current_affairs (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null references public.institutes (id) on delete restrict,
  title text not null check (length(trim(title)) between 1 and 200),
  body text not null check (length(trim(body)) between 1 and 10000),
  category text not null
    check (category in ('national', 'international', 'economy', 'science', 'sports', 'awards', 'other')),
  happened_on date not null,
  source_url text check (source_url ~ '^https://' and length(source_url) <= 500),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (institute_id, id)
);
create index on public.current_affairs (institute_id, happened_on desc);
select app.setup_table('current_affairs', true);
create policy "Read current affairs" on public.current_affairs for select to authenticated
  using (institute_id = any ((select app.granted('current_affairs.read'))::uuid[]));
select app.manage_policy('current_affairs', 'current_affairs.manage', 'title, body, category, happened_on, source_url');
create policy "Manage delete" on public.current_affairs for delete to authenticated
  using (institute_id = any ((select app.granted('current_affairs.manage'))::uuid[]));
grant delete on public.current_affairs to authenticated;

revoke execute on function app.rank_results(uuid), app.award_exam_badges(uuid), app.award_month_badges(date),
  public.student_topics(uuid), public.exam_question_analysis(uuid), public.leaderboard(uuid, date) from public, anon;
grant execute on function public.student_topics(uuid), public.exam_question_analysis(uuid), public.leaderboard(uuid, date)
  to authenticated;
