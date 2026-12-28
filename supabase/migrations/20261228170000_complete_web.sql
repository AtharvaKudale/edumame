-- Closes the gaps between the web application and the feature list:
-- assignment attachments, video files, and fuller reports.

-- ---------------------------------------------------------------------------
-- Files attached to an assignment
-- ---------------------------------------------------------------------------

create table public.assignment_attachments (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  assignment_id uuid not null,
  title text not null check (length(trim(title)) between 1 and 200),
  storage_path text not null unique,
  created_at timestamptz not null default now(),
  unique (institute_id, id),
  foreign key (institute_id, assignment_id) references public.assignments (institute_id, id),
  -- A file can belong only to its own assignment's folder.
  check (storage_path like institute_id || '/' || assignment_id || '/%')
);
create index on public.assignment_attachments (assignment_id);
select app.setup_table('assignment_attachments', true);

-- Whoever may read the assignment may read its files.
create policy "Read attachments" on public.assignment_attachments for select to authenticated
  using (assignment_id in (select a.id from public.assignments a));
create policy "Write attachments" on public.assignment_attachments for insert to authenticated
  with check (assignment_id in (select a.id from public.assignments a where (a.batch_id, a.subject_id) in
    (select p.batch_id, p.subject_id from app.teaching_pairs('assignments.manage') p)));
create policy "Remove attachments" on public.assignment_attachments for delete to authenticated
  using (assignment_id in (select a.id from public.assignments a where (a.batch_id, a.subject_id) in
    (select p.batch_id, p.subject_id from app.teaching_pairs('assignments.manage') p)));
grant select, delete, insert (institute_id, assignment_id, title, storage_path)
  on public.assignment_attachments to authenticated;

create policy "Read attachment files" on storage.objects for select to authenticated
  using (bucket_id = 'learning' and exists
    (select 1 from public.assignment_attachments t where t.storage_path = name));
create policy "Upload attachment files" on storage.objects for insert to authenticated
  with check (bucket_id = 'learning' and exists (select 1 from public.assignments a
    where a.id = app.path_uuid(name, 2) and a.institute_id = app.path_uuid(name, 1)
      and (a.batch_id, a.subject_id) in
        (select p.batch_id, p.subject_id from app.teaching_pairs('assignments.manage') p)));

-- ---------------------------------------------------------------------------
-- Video files. The type decides whether the page shows a player.
-- ---------------------------------------------------------------------------

update storage.buckets set file_size_limit = 52428800,
  allowed_mime_types = allowed_mime_types || array['video/mp4', 'video/webm']
  where id = 'learning';
alter table public.learning_resources add column mime_type text check (length(mime_type) <= 100);
grant insert (mime_type) on public.learning_resources to authenticated;

-- ---------------------------------------------------------------------------
-- Reports. They run as the caller, as before. New filters are optional, so
-- the version of the site that is already running keeps working.
-- ---------------------------------------------------------------------------

drop function public.report_attendance(uuid, date, date, uuid);
create function public.report_attendance(p_institute_id uuid, p_from date, p_to date, p_batch_id uuid default null,
  p_subject_id uuid default null, p_search text default null)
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
    and (p_subject_id is null or s.subject_id = p_subject_id)
    and (p_search is null or strpos(lower(st.full_name || ' ' || st.admission_no), lower(p_search)) > 0)
    and (select app.has(p_institute_id, 'reports.attendance') or app.has(p_institute_id, 'reports.attendance', 'assigned'))
  group by e.id, st.admission_no, st.full_name, c.name, b.name order by 4, 3
$$;

drop function public.report_attendance_days(uuid, date, date, uuid);
create function public.report_attendance_days(p_institute_id uuid, p_from date, p_to date, p_batch_id uuid default null,
  p_subject_id uuid default null, p_search text default null)
returns table (held_on date, attended bigint, absent bigint)
language sql stable set search_path = '' as $$
  select s.held_on, count(*) filter (where r.status in ('present', 'late')), count(*) filter (where r.status = 'absent')
  from public.attendance_records r join public.attendance_sessions s on s.id = r.session_id and s.status = 'submitted'
  where r.institute_id = p_institute_id and s.held_on between p_from and p_to
    and (p_batch_id is null or s.batch_id = p_batch_id)
    and (p_subject_id is null or s.subject_id = p_subject_id)
    and (p_search is null or r.enrollment_id in (select e.id from public.enrollments e
      join public.students st on st.id = e.student_id
      where strpos(lower(st.full_name || ' ' || st.admission_no), lower(p_search)) > 0))
    and (select app.has(p_institute_id, 'reports.attendance') or app.has(p_institute_id, 'reports.attendance', 'assigned'))
  group by 1 order by 1
$$;

create function public.report_attendance_entries(p_institute_id uuid, p_from date, p_to date, p_batch_id uuid default null,
  p_subject_id uuid default null, p_search text default null)
returns table (held_on date, admission_no text, student_name text, batch_name text, subject_name text, status text, remarks text)
language sql stable set search_path = '' as $$
  select s.held_on, st.admission_no, st.full_name, c.name || ' ' || b.name, u.name, r.status, r.remarks
  from public.attendance_records r
  join public.attendance_sessions s on s.id = r.session_id and s.status = 'submitted'
  join public.enrollments e on e.id = r.enrollment_id
  join public.students st on st.id = e.student_id
  join public.subjects u on u.id = s.subject_id
  join public.batches b on b.id = s.batch_id join public.courses c on c.id = b.course_id
  where r.institute_id = p_institute_id and s.held_on between p_from and p_to
    and (p_batch_id is null or s.batch_id = p_batch_id)
    and (p_subject_id is null or s.subject_id = p_subject_id)
    and (p_search is null or strpos(lower(st.full_name || ' ' || st.admission_no), lower(p_search)) > 0)
    and (select app.has(p_institute_id, 'reports.attendance') or app.has(p_institute_id, 'reports.attendance', 'assigned'))
  order by s.held_on desc, 4, 5, st.full_name, r.id
$$;

create function public.report_enrollments(p_institute_id uuid, p_from date, p_to date, p_course_id uuid default null)
returns table (course_name text, batch_name text, year_name text, capacity integer, active bigint, joined bigint,
  completed bigint, withdrawn bigint)
language sql stable set search_path = '' as $$
  select c.name, b.name, y.name, b.capacity, count(e.id) filter (where e.status = 'active'),
    count(e.id) filter (where e.enrolled_on between p_from and p_to),
    count(e.id) filter (where e.status = 'completed'), count(e.id) filter (where e.status = 'withdrawn')
  from public.batches b join public.courses c on c.id = b.course_id
  join public.academic_years y on y.id = b.academic_year_id
  left join public.enrollments e on e.batch_id = b.id
  where b.institute_id = p_institute_id and (p_course_id is null or b.course_id = p_course_id)
    and (select app.has(p_institute_id, 'reports.admissions'))
  group by b.id, c.name, b.name, y.name, y.starts_on, b.capacity order by y.starts_on desc, 1, 2
$$;

drop function public.report_collections(uuid, date, date);
create function public.report_collections(p_institute_id uuid, p_from date, p_to date, p_course_id uuid default null,
  p_batch_id uuid default null)
returns table (month date, method text, payments bigint, amount numeric)
language sql stable set search_path = '' as $$
  select date_trunc('month', p.paid_on)::date, p.method, count(*), sum(p.amount)
  from public.payments p join public.student_invoices i on i.id = p.invoice_id
  join public.enrollments e on e.id = i.enrollment_id join public.batches b on b.id = e.batch_id
  where p.institute_id = p_institute_id and p.status = 'recorded' and p.paid_on between p_from and p_to
    and (p_batch_id is null or b.id = p_batch_id) and (p_course_id is null or b.course_id = p_course_id)
    and (select app.has(p_institute_id, 'reports.finance'))
  group by 1, 2 order by 1, 2
$$;

create function public.report_payments(p_institute_id uuid, p_from date, p_to date, p_course_id uuid default null,
  p_batch_id uuid default null, p_search text default null)
returns table (paid_on date, receipt_no text, invoice_no text, admission_no text, student_name text, batch_name text,
  method text, reference_no text, amount numeric, status text)
language sql stable set search_path = '' as $$
  select p.paid_on, r.receipt_no, i.invoice_no, st.admission_no, st.full_name, c.name || ' ' || b.name,
    p.method, p.reference_no, p.amount, p.status
  from public.payments p join public.student_invoices i on i.id = p.invoice_id
  left join public.receipts r on r.payment_id = p.id
  join public.enrollments e on e.id = i.enrollment_id join public.students st on st.id = e.student_id
  join public.batches b on b.id = e.batch_id join public.courses c on c.id = b.course_id
  where p.institute_id = p_institute_id and p.paid_on between p_from and p_to
    and (p_batch_id is null or b.id = p_batch_id) and (p_course_id is null or b.course_id = p_course_id)
    and (p_search is null or strpos(lower(st.full_name || ' ' || st.admission_no), lower(p_search)) > 0)
    and (select app.has(p_institute_id, 'reports.finance'))
  order by p.paid_on desc, r.receipt_no desc, p.id
$$;

drop function public.report_dues(uuid, uuid);
create function public.report_dues(p_institute_id uuid, p_batch_id uuid default null, p_course_id uuid default null)
returns table (invoice_id uuid, invoice_no text, admission_no text, student_name text, batch_name text,
  total_amount numeric, adjusted numeric, paid numeric, balance numeric, overdue numeric, next_due_on date)
language sql stable set search_path = '' as $$
  select v.invoice_id, v.invoice_no, v.admission_no, v.student_name, c.name || ' ' || b.name,
    v.total_amount, v.adjusted, v.paid, v.balance, v.overdue, v.next_due_on
  from public.invoice_balances v join public.batches b on b.id = v.batch_id join public.courses c on c.id = b.course_id
  where v.institute_id = p_institute_id and v.balance > 0 and (p_batch_id is null or v.batch_id = p_batch_id)
    and (p_course_id is null or b.course_id = p_course_id)
    and (select app.has(p_institute_id, 'reports.finance'))
  order by v.overdue desc, v.balance desc, v.student_name
$$;

drop function public.report_exams(uuid, date, date, uuid);
create function public.report_exams(p_institute_id uuid, p_from date, p_to date, p_batch_id uuid default null,
  p_subject_id uuid default null)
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
    and (p_batch_id is null or e.batch_id = p_batch_id) and (p_subject_id is null or x.subject_id = p_subject_id)
    and (select app.has(p_institute_id, 'reports.academics') or app.has(p_institute_id, 'reports.academics', 'assigned'))
  group by x.id, x.title, x.opens_at, u.name, c.name, b.name order by x.opens_at, 4
$$;

create function public.report_performance(p_institute_id uuid, p_from date, p_to date, p_batch_id uuid default null,
  p_subject_id uuid default null, p_search text default null)
returns table (admission_no text, student_name text, batch_name text, subject_name text, exams bigint, average numeric,
  best numeric, lowest numeric, latest numeric, passed bigint)
language sql stable set search_path = '' as $$
  select st.admission_no, st.full_name, c.name || ' ' || b.name, u.name, count(*),
    round(avg(100.0 * r.total_marks / nullif(r.max_marks, 0)), 1),
    round(max(100.0 * r.total_marks / nullif(r.max_marks, 0)), 1),
    round(min(100.0 * r.total_marks / nullif(r.max_marks, 0)), 1),
    round((array_agg(100.0 * r.total_marks / nullif(r.max_marks, 0) order by x.opens_at desc))[1], 1),
    count(*) filter (where r.is_passed)
  from public.exam_results r join public.exams x on x.id = r.exam_id
  join public.subjects u on u.id = x.subject_id
  join public.enrollments e on e.id = r.enrollment_id join public.students st on st.id = e.student_id
  join public.batches b on b.id = e.batch_id join public.courses c on c.id = b.course_id
  join public.institute_settings s on s.institute_id = x.institute_id
  where r.institute_id = p_institute_id and (x.opens_at at time zone s.time_zone)::date between p_from and p_to
    and (p_batch_id is null or e.batch_id = p_batch_id) and (p_subject_id is null or x.subject_id = p_subject_id)
    and (p_search is null or strpos(lower(st.full_name || ' ' || st.admission_no), lower(p_search)) > 0)
    and (select app.has(p_institute_id, 'reports.academics') or app.has(p_institute_id, 'reports.academics', 'assigned'))
  group by e.id, st.admission_no, st.full_name, c.name, b.name, u.id, u.name order by 3, 2, 4
$$;

grant execute on function public.report_attendance(uuid, date, date, uuid, uuid, text),
  public.report_attendance_days(uuid, date, date, uuid, uuid, text),
  public.report_attendance_entries(uuid, date, date, uuid, uuid, text),
  public.report_enrollments(uuid, date, date, uuid), public.report_collections(uuid, date, date, uuid, uuid),
  public.report_payments(uuid, date, date, uuid, uuid, text), public.report_dues(uuid, uuid, uuid),
  public.report_exams(uuid, date, date, uuid, uuid),
  public.report_performance(uuid, date, date, uuid, uuid, text) to authenticated;
