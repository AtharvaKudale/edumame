-- Corrections of earlier functions. Nothing here changes a table.


-- Applications that led to a student are 'converted', not 'admitted', so the report always said 0.
create or replace function public.report_enquiries(p_institute_id uuid, p_from date, p_to date)
returns table (month date, source text, enquiries bigint, applied bigint, admitted bigint)
language sql stable set search_path = '' as $$
  select date_trunc('month', q.created_at at time zone s.time_zone)::date, q.source, count(*),
    count(*) filter (where exists (select 1 from public.admission_applications a where a.enquiry_id = q.id)),
    count(*) filter (where exists (select 1 from public.admission_applications a where a.enquiry_id = q.id and a.status = 'converted'))
  from public.enquiries q join public.institute_settings s on s.institute_id = q.institute_id
  where q.institute_id = p_institute_id and (select app.has(p_institute_id, 'reports.admissions'))
    and (q.created_at at time zone s.time_zone)::date between p_from and p_to
  group by 1, 2 order by 1, 2
$$;

-- A row could leave a published timetable, an active fee structure or a published exam, because only
-- the new parent was checked.

create or replace function app.lock_published_timetable() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.timetables
             where id in (new.timetable_id, old.timetable_id) and status = 'published') then
    perform app.fail('invalid_state', 'A published timetable cannot change. Copy it to a new draft.');
  end if;
  return coalesce(new, old);
end $$;

create or replace function app.lock_fee_structure() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.fee_structures
             where id in (new.fee_structure_id, old.fee_structure_id) and status <> 'draft') then
    perform app.fail('invalid_state', 'Only a draft fee structure can change');
  end if;
  return coalesce(new, old);
end $$;

create or replace function app.lock_exam_parts() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.exams where id in (new.exam_id, old.exam_id) and status <> 'draft') then
    perform app.fail('invalid_state', 'Only a draft exam can change');
  end if;
  return coalesce(new, old);
end $$;

-- A missing value gave a general error instead of a helpful one.

create or replace function public.request_adjustment(p_invoice_id uuid, p_kind text, p_amount numeric, p_reason text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v public.student_invoices;
  v_id uuid;
begin
  select * into v from public.student_invoices where id = p_invoice_id;
  if not found or not app.has(v.institute_id, 'adjustments.request') then
    perform app.fail('not_found');
  end if;
  if v.status <> 'issued' then
    perform app.fail('invalid_state', 'This invoice is cancelled');
  end if;
  if p_amount > app.invoice_balance(v.id) then
    perform app.fail('limit_exceeded', 'The amount is more than the balance');
  end if;
  insert into public.fee_adjustments (institute_id, invoice_id, kind, amount, reason, requested_by)
    values (v.institute_id, v.id, p_kind, p_amount, trim(p_reason), auth.uid()) returning id into v_id;
  return v_id;
exception when check_violation or not_null_violation then
  perform app.fail('invalid_input', 'Enter a type, an amount above zero and a reason');
end $$;

create or replace function public.save_staff(p_membership_id uuid, p_employee_no text, p_designation text,
  p_joined_on date, p_left_on date, p_employment_status text,
  p_branch_id uuid default null, p_department_id uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_member public.institute_memberships;
  v_id uuid;
begin
  select * into v_member from public.institute_memberships where id = p_membership_id;
  if not found or not app.has(v_member.institute_id, 'staff.manage') then
    perform app.fail('not_found');
  end if;
  insert into public.staff_profiles as s
    (institute_id, user_id, employee_no, designation, joined_on, left_on, employment_status, branch_id, department_id)
  values (v_member.institute_id, v_member.user_id, trim(p_employee_no), nullif(trim(p_designation), ''),
    p_joined_on, p_left_on, p_employment_status, p_branch_id, p_department_id)
  on conflict (institute_id, user_id) do update set employee_no = excluded.employee_no,
    designation = excluded.designation, joined_on = excluded.joined_on, left_on = excluded.left_on,
    employment_status = excluded.employment_status, branch_id = excluded.branch_id,
    department_id = excluded.department_id
  returning s.id into v_id;
  if p_employment_status = 'left' and v_member.status = 'active' then
    perform public.set_member_status(p_membership_id, 'disabled');
  end if;
  return v_id;
exception
  when unique_violation then
    perform app.fail('duplicate', 'Employee number is in use');
  when foreign_key_violation then
    perform app.fail('invalid_input', 'Choose a branch and department of this institute');
  when check_violation or not_null_violation then
    perform app.fail('invalid_input', 'Check the employee number, the dates and the status');
end $$;

-- A transfer keeps the enrollment and changes its batch. Attendance of a day before the transfer
-- belongs to the batch of that day, which the history of the enrollment tells.
create function app.batch_on(p_enrollment_id uuid, p_on date)
returns uuid language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select h.to_batch_id from public.enrollment_history h where h.enrollment_id = e.id
      and (h.created_at at time zone s.time_zone)::date <= p_on order by h.created_at desc limit 1),
    (select h.from_batch_id from public.enrollment_history h where h.enrollment_id = e.id and h.from_batch_id is not null
      and (h.created_at at time zone s.time_zone)::date > p_on order by h.created_at limit 1),
    e.batch_id)
  from public.enrollments e join public.institute_settings s on s.institute_id = e.institute_id
  where e.id = p_enrollment_id
$$;

-- The enrollments of a batch on a day, whatever batch they are in now.
create function app.enrollments_on(p_batch_id uuid, p_on date)
returns setof uuid language sql stable security definer set search_path = '' as $$
  select e.id from public.enrollments e
  where (e.batch_id = p_batch_id
      or e.id in (select h.enrollment_id from public.enrollment_history h where h.from_batch_id = p_batch_id))
    and e.enrolled_on <= p_on and (e.ended_on is null or e.ended_on >= p_on) and app.batch_on(e.id, p_on) = p_batch_id
$$;

-- The list for taking attendance: the students of that day, and those who already have a record for it.
create function public.attendance_students(p_batch_id uuid, p_on date)
returns table (enrollment_id uuid, student_id uuid, full_name text, admission_no text)
language sql stable security definer set search_path = '' as $$
  select e.id, s.id, s.full_name, s.admission_no
  from public.enrollments e join public.students s on s.id = e.student_id
  where (app.has(e.institute_id, 'attendance.record') or app.teaches(p_batch_id, null, 'attendance.record'))
    and exists (select 1 from public.batches b where b.id = p_batch_id and b.institute_id = e.institute_id)
    and (e.id in (select app.enrollments_on(p_batch_id, p_on))
      or e.id in (select r.enrollment_id from public.attendance_records r
        join public.attendance_sessions a on a.id = r.session_id where a.batch_id = p_batch_id and a.held_on = p_on))
  order by s.full_name, e.id
$$;
revoke execute on function app.batch_on(uuid, date), app.enrollments_on(uuid, date),
  public.attendance_students(uuid, date) from public, anon;
grant execute on function public.attendance_students(uuid, date) to authenticated;

create or replace function public.save_attendance(p_batch_id uuid, p_subject_id uuid, p_held_on date, p_records jsonb,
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
          and e.enrolled_on <= p_held_on and (e.ended_on is null or e.ended_on >= p_held_on))
        and i.enrollment_id not in (select app.enrollments_on(p_batch_id, p_held_on))
        and not exists (select 1 from public.attendance_records r
          where r.session_id = v_session.id and r.enrollment_id = i.enrollment_id)) then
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
    select count(*) into v_missing from app.enrollments_on(p_batch_id, p_held_on) e
      where not exists (select 1 from public.attendance_records r
        where r.session_id = v_session.id and r.enrollment_id = e);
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
exception when unique_violation or cardinality_violation then
  perform app.fail('invalid_input', 'A student appears twice');
end $$;

-- Two live classes on one day counted only those that the student had joined, so one of two was "present".
create or replace function public.live_class_attendance(p_batch_id uuid, p_subject_id uuid, p_on date)
returns table (enrollment_id uuid, minutes numeric, suggested text)
language sql stable security definer set search_path = '' as $$
  with held as (
    select c.id, c.starts_at, c.ends_at
    from public.live_classes c join public.institute_settings i on i.institute_id = c.institute_id
    where c.batch_id = p_batch_id and c.subject_id = p_subject_id and c.status = 'scheduled' and c.ends_at <= now()
      and (c.starts_at at time zone i.time_zone)::date = p_on and c.id = any ((select app.run_live_classes())::uuid[])
  ), stays as (
    select h.id, y.enrollment_id, extract(epoch from h.ends_at - h.starts_at) as length,
      min(y.joined_at) > h.starts_at + interval '10 minutes' as is_late,
      sum(greatest(0, extract(epoch from least(y.last_seen_at, h.ends_at) - greatest(y.joined_at, h.starts_at)))) as seconds
    from held h join public.live_class_stays y on y.live_class_id = h.id
    group by h.id, h.starts_at, h.ends_at, y.enrollment_id
  )
  select t.enrollment_id, round(sum(t.seconds) / 60, 0),
    case when count(*) < (select count(*) from held) or sum(t.seconds) < sum(t.length) / 2 then null
      when bool_or(t.is_late) then 'late' else 'present' end
  from stays t group by t.enrollment_id
$$;

-- The lesson that was made for a recording stayed published without anything in it.
create or replace function public.remove_hosted_video(p_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v public.hosted_videos := app.managed_video(p_id);
  v_lessons uuid[];
begin
  select array_agg(r.lesson_id) into v_lessons from public.learning_resources r
    where r.hosted_video_id = v.id and v.live_class_id is not null;
  delete from public.learning_resources where hosted_video_id = v.id;
  delete from public.hosted_videos where id = v.id;
  update public.lessons l set status = 'draft' where l.id = any (v_lessons) and l.status = 'published'
    and nullif(trim(l.body), '') is null
    and not exists (select 1 from public.learning_resources r where r.lesson_id = l.id)
    and not exists (select 1 from public.lesson_questions q where q.lesson_id = l.id);
  return v.host_id;
end $$;

-- Students and parents learn which of their own batches an exam is for. The planner of a parent
-- with two children needs it to show each child only its own exams.
create policy "Read own exam batches" on public.exam_batches for select to authenticated
  using (batch_id = any ((select app.family_batches('exams.read'))::uuid[])
    and exam_id = any ((select app.family_exams())::uuid[]));

-- Counting in the browser stopped at 1,000 pieces of work. Runs as the caller, so RLS decides what counts.
create function public.count_unmarked_work(p_institute_id uuid)
returns int language sql stable security invoker set search_path = '' as $$
  select count(*)::int from (
    select distinct on (w.assignment_id, w.enrollment_id) w.id from public.assignment_submissions w
    where w.institute_id = p_institute_id order by w.assignment_id, w.enrollment_id, w.attempt_no desc) n
  where not exists (select 1 from public.assignment_evaluations e where e.submission_id = n.id)
    and not exists (select 1 from public.assignment_returns r where r.submission_id = n.id)
$$;
revoke execute on function public.count_unmarked_work(uuid) from public, anon;
grant execute on function public.count_unmarked_work(uuid) to authenticated;
