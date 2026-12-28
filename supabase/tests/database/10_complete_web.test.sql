begin;
\ir helpers.psql
select no_plan();

-- Attachments
insert into assignments (institute_id, batch_id, subject_id, title, due_at, max_marks, published_at) values
  (tests.id('alpha'), tests.id('batchA'), tests.id('maths'), 'Shown', now() + interval '1 day', 10, now()),
  (tests.id('alpha'), tests.id('batchA'), tests.id('maths'), 'Hidden', now() + interval '1 day', 10, null);
select tests.keep('shown', (select id from assignments where title = 'Shown'));
select tests.keep('hidden', (select id from assignments where title = 'Hidden'));
create function tests.attach(p_assignment text, p_folder text default null) returns void language sql as $$
  insert into assignment_attachments (institute_id, assignment_id, title, storage_path)
  values (tests.id('alpha'), tests.id(p_assignment), 'Sheet',
    tests.id('alpha') || '/' || tests.id(coalesce(p_folder, p_assignment)) || '/' || gen_random_uuid()) $$;
create function tests.upload(p_assignment text) returns void language sql as $$
  insert into storage.objects (bucket_id, name)
  values ('learning', tests.id('alpha') || '/' || tests.id(p_assignment) || '/' || gen_random_uuid()) $$;
grant execute on function tests.attach(text, text), tests.upload(text) to public;

select tests.login('teacher');
select lives_ok($$ select tests.attach('shown') $$, 'the assigned teacher attaches a file');
select lives_ok($$ select tests.attach('hidden') $$, 'also to a draft');
select lives_ok($$ select tests.upload('shown') $$, 'and uploads it');
select throws_ok($$ select tests.attach('shown', 'hidden') $$, '23514', null, 'a file of another assignment is refused');
select tests.login('teacher2');
select throws_ok($$ select tests.attach('shown') $$, '42501', null, 'a teacher of another batch cannot attach');
select throws_ok($$ select tests.upload('shown') $$, '42501', null, 'nor upload');
select is((select count(*)::int from assignment_attachments), 0, 'nor see files');
select tests.login('student');
select is((select count(*)::int from assignment_attachments), 1, 'a student sees files of published work only');
select throws_ok($$ select tests.attach('shown') $$, '42501', null, 'a student cannot attach');
select throws_ok($$ select tests.upload('shown') $$, '42501', null, 'nor upload to an assignment');
delete from assignment_attachments;
select tests.logout();
select is((select count(*)::int from assignment_attachments where institute_id = tests.id('alpha')), 2, 'the student removed nothing');
select tests.login('student2');
select is((select count(*)::int from assignment_attachments), 0, 'another batch does not');
select tests.login('outsider');
select is((select count(*)::int from assignment_attachments), 0, 'nor does another institute');
select tests.login('teacher');
delete from assignment_attachments where assignment_id = tests.id('hidden');
select is((select count(*)::int from assignment_attachments), 1, 'the teacher removes a file');
select tests.logout();

-- Records for the reports
insert into attendance_sessions (institute_id, batch_id, subject_id, held_on, status, submitted_at)
  values (tests.id('alpha'), tests.id('batchA'), tests.id('maths'), current_date, 'submitted', now()),
         (tests.id('alpha'), tests.id('batchA'), tests.id('physics'), current_date, 'submitted', now()),
         (tests.id('alpha'), tests.id('batchB'), tests.id('maths'), current_date, 'submitted', now());
insert into attendance_records (institute_id, session_id, enrollment_id, status)
  select s.institute_id, s.id, e.id, 'present' from attendance_sessions s join enrollments e on e.batch_id = s.batch_id
  where s.institute_id = tests.id('alpha');
insert into fee_structures (institute_id, name, course_id, academic_year_id)
  values (tests.id('alpha'), 'Fees', tests.id('course'), tests.id('year'));
insert into student_invoices (institute_id, fee_structure_id, invoice_no, enrollment_id, issued_on, total_amount, currency)
  select f.institute_id, f.id, v.no, tests.id(v.enrollment), current_date, v.total, 'INR'
  from fee_structures f, (values ('I1', 'e1', 100), ('I2', 'e2', 200)) v (no, enrollment, total) where f.name = 'Fees' and f.institute_id = tests.id('alpha');
insert into payments (institute_id, invoice_id, amount, method, paid_on, idempotency_key)
  select institute_id, id, 40, 'cash', current_date, gen_random_uuid() from student_invoices
  where institute_id = tests.id('alpha');
insert into exams (institute_id, subject_id, title, opens_at, closes_at, duration_minutes, max_attempts, pass_marks)
  values (tests.id('alpha'), tests.id('maths'), 'X', now(), now() + interval '1 hour', 10, 1, 1);
insert into exam_batches (institute_id, exam_id, batch_id) select institute_id, id, tests.id('batchA') from exams where institute_id = tests.id('alpha');
insert into exam_attempts (institute_id, exam_id, enrollment_id, attempt_no, expires_at, submitted_at, status)
  select institute_id, id, tests.id('e1'), 1, now(), now(), 'submitted' from exams
  where institute_id = tests.id('alpha');
insert into exam_results (institute_id, exam_id, enrollment_id, attempt_id, total_marks, max_marks, is_passed, published_at)
  select x.institute_id, x.id, tests.id('e1'), a.id, 8, 10, true, now() from exams x join exam_attempts a on a.exam_id = x.id
  where x.institute_id = tests.id('alpha');

create function tests.n(p_query text) returns int language plpgsql as $$
declare n int; begin
  execute 'select count(*) from ' || replace(p_query, '$', format('%L::uuid, current_date - 1, current_date + 1', tests.id('alpha'))) into n;
  return n; end $$;
grant execute on function tests.n(text) to public;

select tests.login('admin');
select is(tests.n('report_attendance_entries($)'), 3, 'an administrator sees every attendance entry');
select is(tests.n('report_attendance_entries($, p_subject_id => tests.id(''physics''))'), 1, 'filtered by subject');
select is(tests.n('report_attendance_entries($, p_search => ''one'')'), 2, 'or by student name');
select is(tests.n('report_attendance_entries($, p_search => ''%'')'), 0, 'a wildcard is plain text');
select is(tests.n('report_attendance($, p_search => ''t2'')'), 1, 'the summary finds an admission number');
select is(tests.n('report_attendance_days($, p_subject_id => tests.id(''physics''))'), 1, 'days by subject');
select is((select sum(amount) from report_collections(tests.id('alpha'), current_date - 1, current_date + 1)), 80.00, 'collections add up');
select is((select sum(amount) from report_collections(tests.id('alpha'), current_date - 1, current_date + 1, p_batch_id => tests.id('batchA'))), 40.00, 'also for one batch');
select is((select sum(amount) from report_collections(tests.id('alpha'), current_date - 1, current_date + 1, p_course_id => tests.id('course'))), 80.00, 'and one course');
select is(tests.n('report_payments($, p_batch_id => tests.id(''batchB''))'), 1, 'payments by batch');
select is((select count(*)::int from report_dues(tests.id('alpha'), p_course_id => gen_random_uuid())), 0, 'dues by course');
select results_eq($$ select batch_name, active, joined from report_enrollments(tests.id('alpha'), current_date - 1, current_date + 1) $$,
  $$ values ('A', 1::bigint, 0::bigint), ('B', 1::bigint, 0::bigint) $$, 'enrollments by batch');
select results_eq($$ select student_name, average, passed from report_performance(tests.id('alpha'), current_date - 1, current_date + 1) $$,
  $$ values ('Student One', 80.0, 1::bigint) $$, 'performance by student and subject');
select is(tests.n('report_exams($, p_subject_id => tests.id(''physics''))'), 0, 'exams by subject');
select tests.login('teacher');
select is(tests.n('report_attendance_entries($)'), 1, 'a teacher sees the own subject and batch');
select is(tests.n('report_performance($)'), 1, 'and results of assigned students');
select is(tests.n('report_payments($)') + tests.n('report_enrollments($)'), 0, 'but no payments or enrollment report');
select tests.login('teacher2');
select is(tests.n('report_performance($)'), 0, 'another teacher sees no results');
select tests.login('admissions');
select is(tests.n('report_enrollments($)'), 2, 'admission staff run the enrollment report');
select is(tests.n('report_payments($)') + tests.n('report_attendance_entries($)') + tests.n('report_performance($)'), 0, 'and nothing else');
select tests.login('accountant');
select is(tests.n('report_payments($)'), 2, 'an accountant lists payments');
select is(tests.n('report_enrollments($)') + tests.n('report_performance($)'), 0, 'and nothing else');
select tests.login('student');
select is(tests.n('report_payments($)') + tests.n('report_performance($)') + tests.n('report_attendance_entries($)') + tests.n('report_enrollments($)'), 0, 'a student runs no report');
select tests.login('outsider');
select is(tests.n('report_payments($)') + tests.n('report_performance($)') + tests.n('report_attendance_entries($)') + tests.n('report_enrollments($)'), 0, 'nor does another institute');
select tests.logout();
select * from finish();
rollback;
