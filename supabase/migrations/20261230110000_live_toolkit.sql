-- Tools inside a live class: polls and quick quizzes with points, a queue of raised hands, questions with votes, a stored
-- chat, and a log of who was there for how long. The people in the class use the functions below. The browser and the app
-- tell each other through the video server that something changed, and then read the board again.

alter table public.live_class_joins add column hand_raised_at timestamptz;

-- One row for each stay. A gap of more than 90 seconds starts a new one.
create table public.live_class_stays (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  live_class_id uuid not null,
  enrollment_id uuid not null,
  joined_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  -- Seconds with the class in front, and not behind another window. This is all that is measured.
  active_seconds integer not null default 0 check (active_seconds >= 0),
  foreign key (live_class_id, enrollment_id) references public.live_class_joins (live_class_id, enrollment_id),
  foreign key (institute_id, live_class_id) references public.live_classes (institute_id, id),
  check (last_seen_at >= joined_at)
);
create index on public.live_class_stays (live_class_id, enrollment_id, joined_at);

create table public.live_class_messages (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  live_class_id uuid not null,
  -- Empty for the people who run the class.
  enrollment_id uuid,
  author_name text not null,
  body text not null check (length(trim(body)) between 1 and 500),
  created_at timestamptz not null default clock_timestamp(),
  foreign key (institute_id, live_class_id) references public.live_classes (institute_id, id),
  foreign key (institute_id, enrollment_id) references public.enrollments (institute_id, id)
);
create index on public.live_class_messages (live_class_id, created_at);

create table public.live_class_polls (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  live_class_id uuid not null,
  -- A quiz has a right answer, a time and points. A poll only counts opinions.
  kind text not null check (kind in ('poll', 'quiz')),
  question text not null check (length(trim(question)) between 1 and 500),
  options text[] not null check (array_ndims(options) = 1 and cardinality(options) between 2 and 6
    and array_position(options, null) is null and length(array_to_string(options, '')) <= 1200),
  correct smallint,
  seconds smallint check (seconds between 10 and 300),
  opened_at timestamptz not null default clock_timestamp(),
  closed_at timestamptz,
  unique (institute_id, id),
  foreign key (institute_id, live_class_id) references public.live_classes (institute_id, id),
  check ((kind = 'quiz') = (correct is not null) and (kind = 'quiz') = (seconds is not null)
    and correct between 1 and cardinality(options))
);
create index on public.live_class_polls (live_class_id, opened_at);

create table public.live_class_votes (
  institute_id uuid not null,
  poll_id uuid not null,
  enrollment_id uuid not null,
  choice smallint not null check (choice between 1 and 6),
  points integer not null default 0 check (points between 0 and 1000),
  voted_at timestamptz not null default clock_timestamp(),
  primary key (poll_id, enrollment_id),
  foreign key (institute_id, poll_id) references public.live_class_polls (institute_id, id),
  foreign key (institute_id, enrollment_id) references public.enrollments (institute_id, id)
);
create index on public.live_class_votes (enrollment_id);

create table public.live_class_questions (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  live_class_id uuid not null,
  enrollment_id uuid not null,
  body text not null check (length(trim(body)) between 1 and 500),
  created_at timestamptz not null default clock_timestamp(),
  answered_at timestamptz,
  hidden_at timestamptz,
  unique (institute_id, id),
  foreign key (institute_id, live_class_id) references public.live_classes (institute_id, id),
  foreign key (institute_id, enrollment_id) references public.enrollments (institute_id, id)
);
create index on public.live_class_questions (live_class_id);

create table public.live_class_question_votes (
  institute_id uuid not null,
  question_id uuid not null,
  enrollment_id uuid not null,
  primary key (question_id, enrollment_id),
  foreign key (institute_id, question_id) references public.live_class_questions (institute_id, id),
  foreign key (institute_id, enrollment_id) references public.enrollments (institute_id, id)
);
create index on public.live_class_question_votes (enrollment_id);

-- The classes that the user runs.
create function app.run_live_classes()
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(c.id), '{}') from public.live_classes c
  where c.institute_id = any ((select app.granted('live_classes.manage'))::uuid[])
    or (c.batch_id, c.subject_id) in (select p.batch_id, p.subject_id from app.teaching_pairs('live_classes.manage') p)
$$;
grant execute on function app.run_live_classes() to authenticated;

select app.setup_table(t) from unnest(array['live_class_stays', 'live_class_messages', 'live_class_polls', 'live_class_votes',
  'live_class_questions', 'live_class_question_votes']) t;
-- Tables are read by the people who run the class. Students get what they may see from the functions.
create policy "Read stays" on public.live_class_stays for select to authenticated
  using (live_class_id = any ((select app.run_live_classes())::uuid[]));
create policy "Read messages" on public.live_class_messages for select to authenticated
  using (live_class_id = any ((select app.run_live_classes())::uuid[]));
create policy "Read polls" on public.live_class_polls for select to authenticated
  using (live_class_id = any ((select app.run_live_classes())::uuid[]));
create policy "Read votes" on public.live_class_votes for select to authenticated
  using (poll_id in (select p.id from public.live_class_polls p));
create policy "Read questions" on public.live_class_questions for select to authenticated
  using (live_class_id = any ((select app.run_live_classes())::uuid[]));
create policy "Read question votes" on public.live_class_question_votes for select to authenticated
  using (question_id in (select q.id from public.live_class_questions q));
grant select on public.live_class_stays, public.live_class_messages, public.live_class_polls, public.live_class_votes,
  public.live_class_questions, public.live_class_question_votes to authenticated;

-- ---------------------------------------------------------------------------
-- In the class
-- ---------------------------------------------------------------------------

-- The place of the user in a class that is open: a host without an enrollment, or a student who entered and was not sent out.
create function app.live_seat(p_id uuid, out institute_id uuid, out enrollment_id uuid, out is_host boolean)
language plpgsql stable security definer set search_path = '' as $$
declare v public.live_classes;
begin
  select * into v from public.live_classes where id = p_id;
  if not found then
    perform app.fail('not_found');
  end if;
  institute_id := v.institute_id;
  is_host := app.can_run_live_class(v.institute_id, v.batch_id, v.subject_id);
  if not is_host then
    select j.enrollment_id into enrollment_id from public.live_class_joins j
      join public.enrollments e on e.id = j.enrollment_id and e.status = 'active'
      join public.students s on s.id = e.student_id and s.user_id = auth.uid()
      where j.live_class_id = v.id and j.removed_at is null
        and v.institute_id = any (app.granted('live_classes.read', 'own'));
    if enrollment_id is null then
      perform app.fail('not_found');
    end if;
  end if;
  if v.status <> 'scheduled' or now() >= v.ends_at then
    perform app.fail('window_closed', 'This class is over');
  end if;
end $$;

create function app.live_poll_is_open(p public.live_class_polls)
returns boolean language sql stable set search_path = '' as $$
  select p.closed_at is null and (p.seconds is null or clock_timestamp() < p.opened_at + make_interval(secs => p.seconds))
$$;

-- Everything around the picture. A student sees the counts of a poll after voting, and the right answer of a quiz
-- after it closed.
create function app.live_board(p_id uuid, p_enrollment uuid, p_is_host boolean)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  p public.live_class_polls;
  v_is_open boolean;
  v_choice int;
  v_poll jsonb;
begin
  select * into p from public.live_class_polls where live_class_id = p_id order by opened_at desc limit 1;
  if found then
    v_is_open := app.live_poll_is_open(p);
    select choice into v_choice from public.live_class_votes where poll_id = p.id and enrollment_id = p_enrollment;
    v_poll := jsonb_build_object('id', p.id, 'kind', p.kind, 'question', p.question, 'options', p.options, 'is_open', v_is_open,
      'seconds_left', case when v_is_open and p.seconds is not null
        then ceil(extract(epoch from p.opened_at + make_interval(secs => p.seconds) - clock_timestamp())) end,
      'my_choice', v_choice, 'correct', case when not v_is_open or p_is_host then p.correct end,
      'my_points', (select points from public.live_class_votes where poll_id = p.id and enrollment_id = p_enrollment
        and not v_is_open),
      'answers', (select count(*) from public.live_class_votes where poll_id = p.id),
      'counts', case when p_is_host or not v_is_open or (p.kind = 'poll' and v_choice is not null) then
        (select jsonb_agg((select count(*) from public.live_class_votes w where w.poll_id = p.id and w.choice = n) order by n)
          from generate_series(1, cardinality(p.options)) n) end);
  end if;
  return jsonb_build_object('poll', v_poll,
    'leaders', coalesce((select jsonb_agg(jsonb_build_object('place', r.place, 'name', r.full_name, 'points', r.points,
        'is_me', r.is_me) order by r.place, r.full_name) from (
      select rank() over (order by sum(w.points) desc) as place, s.full_name, sum(w.points) as points,
        e.id is not distinct from p_enrollment as is_me
      from public.live_class_polls q join public.live_class_votes w on w.poll_id = q.id
      join public.enrollments e on e.id = w.enrollment_id join public.students s on s.id = e.student_id
      -- Points of a quiz that still runs would give the right answer away.
      where q.live_class_id = p_id and q.kind = 'quiz' and not app.live_poll_is_open(q) group by e.id, s.full_name) r
      where r.place <= 10 or r.is_me), '[]'),
    'questions', coalesce((select jsonb_agg(jsonb_build_object('id', q.id, 'name', q.full_name, 'body', q.body, 'votes', q.votes,
        'is_mine', q.enrollment_id is not distinct from p_enrollment, 'is_voted', q.is_voted, 'is_answered', q.answered_at is not null)
        order by q.answered_at is not null, q.votes desc, q.created_at) from (
      select t.*, s.full_name, (select count(*) from public.live_class_question_votes w where w.question_id = t.id) as votes,
        exists (select 1 from public.live_class_question_votes w where w.question_id = t.id and w.enrollment_id = p_enrollment) as is_voted
      from public.live_class_questions t join public.enrollments e on e.id = t.enrollment_id
      join public.students s on s.id = e.student_id
      where t.live_class_id = p_id and t.hidden_at is null order by t.created_at desc limit 200) q), '[]'),
    -- Only of people who are still here.
    'hands', coalesce((select jsonb_agg(jsonb_build_object('identity', j.enrollment_id, 'name', s.full_name) order by j.hand_raised_at)
      from public.live_class_joins j join public.enrollments e on e.id = j.enrollment_id join public.students s on s.id = e.student_id
      where j.live_class_id = p_id and j.hand_raised_at is not null and j.removed_at is null
        and exists (select 1 from public.live_class_stays y where y.live_class_id = p_id and y.enrollment_id = j.enrollment_id
          and y.last_seen_at > now() - interval '90 seconds')), '[]'));
end $$;

create function public.live_class_board(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare s record;
begin
  select * into s from app.live_seat(p_id);
  return app.live_board(p_id, s.enrollment_id, s.is_host);
end $$;

-- Called when someone comes in and every 20 seconds after that. It keeps the log of a student and returns the board.
create function public.live_class_pulse(p_id uuid, p_is_active boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  s record;
  y public.live_class_stays;
begin
  select * into s from app.live_seat(p_id);
  if not s.is_host then
    -- Serializes two devices of one student.
    perform 1 from public.live_class_joins where live_class_id = p_id and enrollment_id = s.enrollment_id for update;
    select * into y from public.live_class_stays where live_class_id = p_id and enrollment_id = s.enrollment_id
      order by joined_at desc limit 1;
    if y.id is null or y.last_seen_at < now() - interval '90 seconds' then
      insert into public.live_class_stays (institute_id, live_class_id, enrollment_id) values (s.institute_id, p_id, s.enrollment_id);
    else
      update public.live_class_stays set last_seen_at = greatest(last_seen_at, now()), active_seconds = active_seconds
        + case when p_is_active then greatest(0, round(extract(epoch from now() - y.last_seen_at)))::int else 0 end where id = y.id;
    end if;
  end if;
  return app.live_board(p_id, s.enrollment_id, s.is_host);
end $$;

create function public.raise_live_hand(p_id uuid, p_is_up boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare s record;
begin
  select * into s from app.live_seat(p_id);
  update public.live_class_joins set hand_raised_at = case when p_is_up then coalesce(hand_raised_at, clock_timestamp()) end
    where live_class_id = p_id and enrollment_id = s.enrollment_id;
end $$;

-- The teacher takes a hand down, for example when the student may speak.
create function public.lower_live_hand(p_id uuid, p_enrollment_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform app.managed_live_class(p_id);
  update public.live_class_joins set hand_raised_at = null where live_class_id = p_id and enrollment_id = p_enrollment_id;
end $$;

create function public.send_live_message(p_id uuid, p_body text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  s record;
  v_id uuid;
begin
  select * into s from app.live_seat(p_id);
  if not s.is_host and (select count(*) from public.live_class_messages where live_class_id = p_id
      and enrollment_id = s.enrollment_id and created_at > now() - interval '1 minute') >= 20 then
    perform app.fail('limit_exceeded', 'Wait a moment before you write again');
  end if;
  insert into public.live_class_messages (institute_id, live_class_id, enrollment_id, author_name, body)
    values (s.institute_id, p_id, s.enrollment_id, coalesce((select t.full_name from public.enrollments e
      join public.students t on t.id = e.student_id where e.id = s.enrollment_id), app.my_name()), trim(p_body)) returning id into v_id;
  return v_id;
exception when check_violation or not_null_violation then
  perform app.fail('invalid_input', 'Write up to 500 characters');
end $$;

-- The latest 200 messages, oldest first, for someone who comes in.
create function public.live_class_chat(p_id uuid)
returns table (id uuid, author_name text, body text, is_host boolean, is_mine boolean, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare s record;
begin
  select * into s from app.live_seat(p_id);
  return query select m.* from (
    select m.id, m.author_name, m.body, m.enrollment_id is null, m.enrollment_id = s.enrollment_id, m.created_at
    from public.live_class_messages m where m.live_class_id = p_id order by m.created_at desc limit 200) m order by m.created_at;
end $$;

-- Starts a poll, or a quiz when p_correct is given. The one before it closes.
create function public.open_live_poll(p_id uuid, p_question text, p_options text[], p_correct int, p_seconds int)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v public.live_classes := app.managed_live_class(p_id);
  v_id uuid;
begin
  if v.status <> 'scheduled' or now() >= v.ends_at then
    perform app.fail('window_closed', 'This class is over');
  end if;
  update public.live_class_polls set closed_at = clock_timestamp() where live_class_id = v.id and closed_at is null;
  insert into public.live_class_polls (institute_id, live_class_id, kind, question, options, correct, seconds)
    values (v.institute_id, v.id, case when p_correct is null then 'poll' else 'quiz' end, trim(p_question), p_options, p_correct,
      case when p_correct is not null then coalesce(p_seconds, 30) end) returning id into v_id;
  return v_id;
exception when check_violation or not_null_violation then
  perform app.fail('invalid_input', 'Write a question and between 2 and 6 options. A quiz takes 10 to 300 seconds');
end $$;

create function public.close_live_poll(p_poll_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_class uuid;
begin
  select live_class_id into v_class from public.live_class_polls where id = p_poll_id;
  perform app.managed_live_class(v_class);
  update public.live_class_polls set closed_at = clock_timestamp() where id = p_poll_id and closed_at is null;
end $$;

-- A quiz takes one answer. A right one earns 500 points and up to 500 more for speed. A vote in a poll can change.
create function public.vote_live_poll(p_poll_id uuid, p_choice int)
returns void language plpgsql security definer set search_path = '' as $$
declare
  p public.live_class_polls;
  s record;
begin
  select * into p from public.live_class_polls where id = p_poll_id;
  select * into s from app.live_seat(p.live_class_id);
  if s.enrollment_id is null then
    perform app.fail('not_permitted', 'Only students answer');
  end if;
  if not app.live_poll_is_open(p) then
    perform app.fail('window_closed', 'The time is up');
  end if;
  if p_choice is null or p_choice not between 1 and cardinality(p.options) then
    perform app.fail('invalid_input');
  end if;
  insert into public.live_class_votes as w (institute_id, poll_id, enrollment_id, choice, points)
    values (p.institute_id, p.id, s.enrollment_id, p_choice, case when p_choice = p.correct then 500 + least(500, greatest(0,
      round(500 * (1 - extract(epoch from clock_timestamp() - p.opened_at) / p.seconds))))::int else 0 end)
    on conflict (poll_id, enrollment_id) do update set choice = excluded.choice, voted_at = excluded.voted_at where p.kind = 'poll';
  if not found then
    perform app.fail('invalid_state', 'You already answered');
  end if;
end $$;

create function public.ask_live_question(p_id uuid, p_body text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  s record;
  v_id uuid;
begin
  select * into s from app.live_seat(p_id);
  if s.enrollment_id is null then
    perform app.fail('not_permitted', 'Only students ask here');
  end if;
  if (select count(*) from public.live_class_questions where live_class_id = p_id and enrollment_id = s.enrollment_id) >= 20 then
    perform app.fail('limit_exceeded', 'You asked 20 questions in this class');
  end if;
  insert into public.live_class_questions (institute_id, live_class_id, enrollment_id, body)
    values (s.institute_id, p_id, s.enrollment_id, trim(p_body)) returning id into v_id;
  return v_id;
exception when check_violation or not_null_violation then
  perform app.fail('invalid_input', 'Write up to 500 characters');
end $$;

create function public.vote_live_question(p_question_id uuid, p_is_up boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  q public.live_class_questions;
  s record;
begin
  select * into q from public.live_class_questions where id = p_question_id and hidden_at is null;
  select * into s from app.live_seat(q.live_class_id);
  if s.enrollment_id is null or s.enrollment_id = q.enrollment_id then
    perform app.fail('not_permitted', 'Vote for the questions of others');
  end if;
  if p_is_up then
    insert into public.live_class_question_votes values (q.institute_id, q.id, s.enrollment_id) on conflict do nothing;
  else
    delete from public.live_class_question_votes where question_id = q.id and enrollment_id = s.enrollment_id;
  end if;
end $$;

create function public.settle_live_question(p_question_id uuid, p_action text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_class uuid;
begin
  select live_class_id into v_class from public.live_class_questions where id = p_question_id;
  perform app.managed_live_class(v_class);
  if p_action not in ('answered', 'open', 'hide') or p_action is null then
    perform app.fail('invalid_input');
  end if;
  update public.live_class_questions set answered_at = case p_action when 'answered' then now() when 'hide' then answered_at end,
    hidden_at = case when p_action = 'hide' then now() end where id = p_question_id;
end $$;

-- ---------------------------------------------------------------------------
-- After the class
-- ---------------------------------------------------------------------------

-- Every student of the batch with the time in the class, for the people who run it.
create function public.live_class_log(p_id uuid)
returns table (enrollment_id uuid, admission_no text, student_name text, first_joined_at timestamptz, last_left_at timestamptz,
  stays int, minutes numeric, active_minutes numeric, removed_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select e.id, st.admission_no, st.full_name, coalesce(min(y.joined_at), j.joined_at), max(y.last_seen_at), count(y.id)::int,
    round(coalesce(sum(extract(epoch from y.last_seen_at - y.joined_at)), 0) / 60, 1),
    round(coalesce(sum(y.active_seconds), 0) / 60.0, 1), j.removed_at
  from public.live_classes c join public.enrollments e on e.batch_id = c.batch_id
  join public.students st on st.id = e.student_id
  left join public.live_class_joins j on j.live_class_id = c.id and j.enrollment_id = e.id
  left join public.live_class_stays y on y.live_class_id = c.id and y.enrollment_id = e.id
  where c.id = p_id and c.id = any ((select app.run_live_classes())::uuid[]) and (e.status = 'active' or j.enrollment_id is not null)
  group by e.id, st.admission_no, st.full_name, j.joined_at, j.removed_at order by st.full_name, e.id
$$;

-- What the live classes of a day suggest for the attendance sheet: present after half of the class, and late when the
-- student came more than 10 minutes after the start. The teacher still checks and submits the sheet.
create function public.live_class_attendance(p_batch_id uuid, p_subject_id uuid, p_on date)
returns table (enrollment_id uuid, minutes numeric, suggested text)
language sql stable security definer set search_path = '' as $$
  select t.enrollment_id, round(sum(t.seconds) / 60, 0),
    case when sum(t.seconds) < sum(t.length) / 2 then null when bool_or(t.is_late) then 'late' else 'present' end
  from (select c.id, y.enrollment_id, extract(epoch from c.ends_at - c.starts_at) as length,
      min(y.joined_at) > c.starts_at + interval '10 minutes' as is_late,
      sum(greatest(0, extract(epoch from least(y.last_seen_at, c.ends_at) - greatest(y.joined_at, c.starts_at)))) as seconds
    from public.live_classes c join public.institute_settings i on i.institute_id = c.institute_id
    join public.live_class_stays y on y.live_class_id = c.id
    where c.batch_id = p_batch_id and c.subject_id = p_subject_id and c.status = 'scheduled' and c.ends_at <= now()
      and (c.starts_at at time zone i.time_zone)::date = p_on and c.id = any ((select app.run_live_classes())::uuid[])
    group by c.id, y.enrollment_id) t
  group by t.enrollment_id
$$;

revoke execute on function app.live_seat(uuid), app.live_board(uuid, uuid, boolean), app.live_poll_is_open(public.live_class_polls),
  public.live_class_board(uuid), public.live_class_pulse(uuid, boolean), public.raise_live_hand(uuid, boolean),
  public.lower_live_hand(uuid, uuid), public.send_live_message(uuid, text), public.live_class_chat(uuid),
  public.open_live_poll(uuid, text, text[], int, int), public.close_live_poll(uuid), public.vote_live_poll(uuid, int),
  public.ask_live_question(uuid, text), public.vote_live_question(uuid, boolean), public.settle_live_question(uuid, text),
  public.live_class_log(uuid), public.live_class_attendance(uuid, uuid, date) from public, anon;
grant execute on function public.live_class_board(uuid), public.live_class_pulse(uuid, boolean), public.raise_live_hand(uuid, boolean),
  public.lower_live_hand(uuid, uuid), public.send_live_message(uuid, text), public.live_class_chat(uuid),
  public.open_live_poll(uuid, text, text[], int, int), public.close_live_poll(uuid), public.vote_live_poll(uuid, int),
  public.ask_live_question(uuid, text), public.vote_live_question(uuid, boolean), public.settle_live_question(uuid, text),
  public.live_class_log(uuid), public.live_class_attendance(uuid, uuid, date) to authenticated;
