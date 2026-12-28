-- Measures typical queries with a full institute, as the roles that run them.
-- Needs the seed. Everything is rolled back.
\set ON_ERROR_STOP on
begin;
set local search_path = public, extensions;
set local session_replication_role = replica; -- no triggers while loading
create temp table ctx on commit drop as
  select i.id as inst, y.id as yr, c.id as course, s.id as subject from institutes i
  join academic_years y on y.institute_id = i.id join courses c on c.institute_id = i.id and c.code = 'SCI-11'
  join subjects s on s.institute_id = i.id and s.code = 'MAT' where i.slug = 'demo';
insert into batches (institute_id, course_id, academic_year_id, name, capacity)
  select inst, course, yr, 'P' || n, 60 from ctx, generate_series(1, 60) n;
insert into students (institute_id, admission_no, full_name, date_of_birth)
  select inst, 'P/' || n, 'Bulk ' || n, '2010-01-01' from ctx, generate_series(1, 3000) n;
insert into enrollments (institute_id, student_id, batch_id, enrolled_on)
  select s.institute_id, s.id, b.id, current_date - 100 from students s
  join batches b on b.institute_id = s.institute_id and b.name = 'P' || (1 + substr(s.admission_no, 3)::int % 60)
  where s.admission_no like 'P/%';
insert into attendance_sessions (institute_id, batch_id, subject_id, held_on, status, submitted_at)
  select inst, b.id, subject, current_date - d, 'submitted', now() from ctx join batches b on b.name like 'P%' and b.institute_id = inst,
  generate_series(1, 80) d;
insert into attendance_records (institute_id, session_id, enrollment_id, status)
  select s.institute_id, s.id, e.id, case when random() < 0.9 then 'present' else 'absent' end
  from attendance_sessions s join enrollments e on e.batch_id = s.batch_id where s.held_on < current_date;
insert into fee_structures (id, institute_id, name, course_id, academic_year_id, status)
  select gen_random_uuid(), inst, 'Perf', course, yr, 'active' from ctx;
insert into student_invoices (institute_id, invoice_no, enrollment_id, fee_structure_id, issued_on, total_amount, currency, status)
  select e.institute_id, 'P-' || row_number() over (), e.id, (select id from fee_structures where name = 'Perf'), current_date - 60, 3000, 'INR', 'issued'
  from enrollments e join students s on s.id = e.student_id and s.admission_no like 'P/%';
insert into fee_installments (institute_id, invoice_id, position, due_on, amount)
  select institute_id, id, n, current_date - 60 + n * 30, 1000 from student_invoices, generate_series(1, 3) n where invoice_no like 'P-%';
insert into payments (institute_id, invoice_id, amount, method, paid_on, idempotency_key, status)
  select institute_id, id, 1000, 'cash', current_date - 30, gen_random_uuid(), 'recorded' from student_invoices where invoice_no like 'P-%';
set local session_replication_role = origin;
analyze students; analyze enrollments; analyze attendance_sessions; analyze attendance_records; analyze batches;
analyze student_invoices; analyze fee_installments; analyze payments;

create temp table timing (who text, what text, ms numeric) on commit drop;
create function pg_temp.time_as(p_email text, p_what text, p_sql text) returns void language plpgsql as $$
declare t timestamptz; v numeric; u uuid := (select id from auth.users where email = p_email);
begin
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  set local role authenticated;
  t := clock_timestamp();
  execute 'select count(*) from (' || p_sql || ') q';
  v := extract(epoch from clock_timestamp() - t) * 1000;
  reset role;
  insert into timing values (split_part(p_email, '@', 1), p_what, round(v, 1));
end $$;

select pg_temp.time_as(e || '@example.test', w, q) from (values
  ('admin', 'students, first page', 'select id, full_name from students order by full_name limit 20'),
  ('admin', 'students, search', $q$select id from students where full_name ilike '%Bulk 29%' limit 20$q$),
  ('admin', 'invoices, first page', 'select invoice_id, balance from invoice_balances order by issued_on desc limit 20'),
  ('admin', 'fee totals', $q$select * from get_fee_totals((select id from institutes where slug = 'demo'))$q$),
  ('admin', 'dues report', $q$select * from report_dues((select id from institutes where slug = 'demo'))$q$),
  ('admin', 'attendance report, 90 days', $q$select * from report_attendance((select id from institutes where slug = 'demo'), current_date - 90, current_date)$q$),
  ('admin', 'attendance history, 90 days', $q$select * from report_attendance_entries((select id from institutes where slug = 'demo'), current_date - 90, current_date)$q$),
  ('teacher', 'attendance history, 90 days', $q$select * from report_attendance_entries((select id from institutes where slug = 'demo'), current_date - 90, current_date)$q$),
  ('admin', 'payments report', $q$select * from report_payments((select id from institutes where slug = 'demo'), current_date - 90, current_date)$q$),
  ('admin', 'enrollment report', $q$select * from report_enrollments((select id from institutes where slug = 'demo'), current_date - 90, current_date)$q$),
  ('admin', 'performance report', $q$select * from report_performance((select id from institutes where slug = 'demo'), current_date - 90, current_date)$q$),
  ('admin', 'audit log, first page', 'select id from audit_logs order by occurred_at desc limit 20'),
  ('teacher', 'students, first page', 'select id, full_name from students order by full_name limit 20'),
  ('teacher', 'attendance report, 90 days', $q$select * from report_attendance((select id from institutes where slug = 'demo'), current_date - 90, current_date)$q$),
  ('parent1', 'attendance totals', 'select * from attendance_totals'),
  ('parent1', 'invoices', 'select * from invoice_balances'),
  ('student1', 'exams', 'select * from exams'),
  ('student1', 'assignments', 'select * from assignments')) v(e, w, q);
select count(*) as attendance_records from attendance_records;
select * from timing order by ms desc;
rollback;
