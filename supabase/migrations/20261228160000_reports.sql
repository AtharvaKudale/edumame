-- Milestone 10: reports. Every function runs as the caller, so Row-Level Security
-- limits each number to the records the caller may read.

create function public.report_enquiries(p_institute_id uuid, p_from date, p_to date)
returns table (month date, source text, enquiries bigint, applied bigint, admitted bigint)
language sql stable set search_path = '' as $$
  select date_trunc('month', q.created_at at time zone s.time_zone)::date, q.source, count(*),
    count(*) filter (where exists (select 1 from public.admission_applications a where a.enquiry_id = q.id)),
    count(*) filter (where exists (select 1 from public.admission_applications a where a.enquiry_id = q.id and a.status = 'admitted'))
  from public.enquiries q join public.institute_settings s on s.institute_id = q.institute_id
  where q.institute_id = p_institute_id and (select app.has(p_institute_id, 'reports.admissions'))
    and (q.created_at at time zone s.time_zone)::date between p_from and p_to
  group by 1, 2 order by 1, 2
$$;

create function public.report_attendance(p_institute_id uuid, p_from date, p_to date, p_batch_id uuid default null)
returns table (enrollment_id uuid, admission_no text, student_name text, batch_name text, classes bigint,
  present bigint, late bigint, absent bigint, excused bigint, percentage numeric)
language sql stable set search_path = '' as $$
  select e.id, st.admission_no, st.full_name, c.name || ' ' || b.name, count(*),
    count(*) filter (where r.status = 'present'), count(*) filter (where r.status = 'late'),
    count(*) filter (where r.status = 'absent'), count(*) filter (where r.status = 'excused'),
    round(100.0 * count(*) filter (where r.status in ('present', 'late'))
      / nullif(count(*) filter (where r.status <> 'excused'), 0), 1)
  from public.attendance_records r
  join public.attendance_sessions s on s.id = r.session_id and s.status = 'submitted'
  join public.enrollments e on e.id = r.enrollment_id
  join public.students st on st.id = e.student_id
  join public.batches b on b.id = s.batch_id join public.courses c on c.id = b.course_id
  where r.institute_id = p_institute_id and s.held_on between p_from and p_to
    and (p_batch_id is null or s.batch_id = p_batch_id)
    and (select app.has(p_institute_id, 'reports.attendance') or app.has(p_institute_id, 'reports.attendance', 'assigned'))
  group by e.id, st.admission_no, st.full_name, c.name, b.name order by 4, 3
$$;

create function public.report_attendance_days(p_institute_id uuid, p_from date, p_to date, p_batch_id uuid default null)
returns table (held_on date, attended bigint, absent bigint)
language sql stable set search_path = '' as $$
  select s.held_on, count(*) filter (where r.status in ('present', 'late')), count(*) filter (where r.status = 'absent')
  from public.attendance_records r join public.attendance_sessions s on s.id = r.session_id and s.status = 'submitted'
  where r.institute_id = p_institute_id and s.held_on between p_from and p_to
    and (p_batch_id is null or s.batch_id = p_batch_id)
    and (select app.has(p_institute_id, 'reports.attendance') or app.has(p_institute_id, 'reports.attendance', 'assigned'))
  group by 1 order by 1
$$;

create function public.report_collections(p_institute_id uuid, p_from date, p_to date)
returns table (month date, method text, payments bigint, amount numeric)
language sql stable set search_path = '' as $$
  select date_trunc('month', p.paid_on)::date, p.method, count(*), sum(p.amount)
  from public.payments p
  where p.institute_id = p_institute_id and p.status = 'recorded' and p.paid_on between p_from and p_to
    and (select app.has(p_institute_id, 'reports.finance'))
  group by 1, 2 order by 1, 2
$$;

create function public.report_dues(p_institute_id uuid, p_batch_id uuid default null)
returns table (invoice_id uuid, invoice_no text, admission_no text, student_name text, batch_name text,
  total_amount numeric, adjusted numeric, paid numeric, balance numeric, overdue numeric, next_due_on date)
language sql stable set search_path = '' as $$
  select v.invoice_id, v.invoice_no, v.admission_no, v.student_name, c.name || ' ' || b.name,
    v.total_amount, v.adjusted, v.paid, v.balance, v.overdue, v.next_due_on
  from public.invoice_balances v join public.batches b on b.id = v.batch_id join public.courses c on c.id = b.course_id
  where v.institute_id = p_institute_id and v.balance > 0 and (p_batch_id is null or v.batch_id = p_batch_id)
    and (select app.has(p_institute_id, 'reports.finance'))
  order by v.overdue desc, v.balance desc, v.student_name
$$;

create function public.report_exams(p_institute_id uuid, p_from date, p_to date, p_batch_id uuid default null)
returns table (exam_id uuid, title text, subject_name text, batch_name text, students bigint, average numeric,
  highest numeric, lowest numeric, max_marks numeric, passed bigint)
language sql stable set search_path = '' as $$
  select x.id, x.title, u.name, c.name || ' ' || b.name, count(*), round(avg(r.total_marks), 2), max(r.total_marks),
    min(r.total_marks), max(r.max_marks), count(*) filter (where r.is_passed)
  from public.exam_results r join public.exams x on x.id = r.exam_id
  join public.subjects u on u.id = x.subject_id
  join public.enrollments e on e.id = r.enrollment_id
  join public.batches b on b.id = e.batch_id join public.courses c on c.id = b.course_id
  join public.institute_settings s on s.institute_id = x.institute_id
  where r.institute_id = p_institute_id and (x.opens_at at time zone s.time_zone)::date between p_from and p_to
    and (p_batch_id is null or e.batch_id = p_batch_id)
    and (select app.has(p_institute_id, 'reports.academics') or app.has(p_institute_id, 'reports.academics', 'assigned'))
  group by x.id, x.title, x.opens_at, u.name, c.name, b.name order by x.opens_at, 4
$$;

-- Totals for the dashboard, computed in the database so no row limit applies.
create function public.get_fee_totals(p_institute_id uuid)
returns table (outstanding numeric, overdue numeric, collected_this_month numeric)
language sql stable set search_path = '' as $$
  select coalesce(sum(v.balance), 0), coalesce(sum(v.overdue), 0),
    (select coalesce(sum(p.amount), 0) from public.payments p where p.institute_id = p_institute_id
      and p.status = 'recorded' and p.paid_on >= date_trunc('month', app.today(p_institute_id))::date)
  from public.invoice_balances v where v.institute_id = p_institute_id
$$;

grant execute on function public.get_fee_totals(uuid), public.report_enquiries(uuid, date, date), public.report_attendance(uuid, date, date, uuid),
  public.report_attendance_days(uuid, date, date, uuid), public.report_collections(uuid, date, date),
  public.report_dues(uuid, uuid), public.report_exams(uuid, date, date, uuid) to authenticated;
