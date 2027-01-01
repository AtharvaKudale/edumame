begin;
\ir helpers.psql
select no_plan();

-- Enquiry report
insert into enquiries (institute_id, prospect_name, phone) values (tests.id('alpha'), 'P', '9000000001');
insert into admission_applications (institute_id, enquiry_id, applicant_name, date_of_birth, guardian_name, guardian_phone, course_id, academic_year_id, status, converted_student_id)
  select institute_id, id, 'P', '2010-01-01', 'G', '9000000001', tests.id('course'), tests.id('year'), 'converted', tests.id('s1') from enquiries where institute_id = tests.id('alpha');
select tests.login('admin');
select is((select sum(admitted)::int from report_enquiries(tests.id('alpha'), current_date - 1, current_date + 1)), 1,
  'the enquiry report counts admitted students');
select tests.logout();

-- A row cannot leave a parent that is locked
insert into timetables (institute_id, batch_id, effective_from, status) values
  (tests.id('alpha'), tests.id('batchA'), current_date - 30, 'draft'), (tests.id('alpha'), tests.id('batchB'), current_date - 30, 'draft');
insert into timetable_entries (institute_id, timetable_id, weekday, starts_at, ends_at, subject_id, staff_id)
  select institute_id, id, 1, '09:00', '10:00', tests.id('maths'), tests.id('staff:teacher') from timetables where batch_id = tests.id('batchA');
update timetables set status = 'published' where batch_id = tests.id('batchA');
select throws_ok($$ update timetable_entries set timetable_id = (select id from timetables where batch_id = tests.id('batchB')) $$,
  'P0001', 'invalid_state', 'an entry does not leave a published timetable');

-- Transfer: Student One was in batch A until yesterday and is in batch B since
update batches set capacity = 5 where id = tests.id('batchB');
insert into enrollment_history (institute_id, enrollment_id, to_batch_id, to_status, reason, created_at)
  values (tests.id('alpha'), tests.id('e1'), tests.id('batchA'), 'active', 'New', now() - interval '100 days');
insert into enrollment_history (institute_id, enrollment_id, from_batch_id, to_batch_id, from_status, to_status, reason, created_at)
  values (tests.id('alpha'), tests.id('e1'), tests.id('batchA'), tests.id('batchB'), 'active', 'active', 'Moved', now() - interval '2 days');
update enrollments set batch_id = tests.id('batchB') where id = tests.id('e1');

select tests.login('teacher');
select is((select array_agg(enrollment_id) from attendance_students(tests.id('batchA'), current_date - 10)), array[tests.id('e1')],
  'the old batch lists the student for a day before the transfer');
select is_empty($$ select 1 from attendance_students(tests.id('batchA'), current_date) $$, 'but not today');
select is_empty($$ select 1 from attendance_students(tests.id('batchB'), current_date) $$, 'a teacher gets no list of another batch');
select lives_ok($$ select save_attendance(tests.id('batchA'), tests.id('maths'), current_date - 10,
  jsonb_build_array(jsonb_build_object('enrollment_id', tests.id('e1'), 'status', 'present'))) $$, 'and its teacher records that day');
select throws_ok($$ select save_attendance(tests.id('batchA'), tests.id('maths'), current_date - 9, '[]') $$,
  'P0001', 'invalid_input', 'nobody of that day may be missing');
select throws_ok($$ select save_attendance(tests.id('batchA'), tests.id('maths'), current_date - 9,
  jsonb_build_array(jsonb_build_object('enrollment_id', tests.id('e1'), 'status', 'present'),
    jsonb_build_object('enrollment_id', tests.id('e1'), 'status', 'absent'))) $$,
  'P0001', 'invalid_input', 'a student who is listed twice gives a clear message');
select tests.login('teacher2');
select is((select array_agg(enrollment_id) from attendance_students(tests.id('batchB'), current_date - 10)), array[tests.id('e2')],
  'the new batch does not ask for days before the transfer');
select lives_ok($$ select save_attendance(tests.id('batchB'), tests.id('maths'), current_date - 10,
  jsonb_build_array(jsonb_build_object('enrollment_id', tests.id('e2'), 'status', 'present'))) $$, 'so those days can be submitted');
select is((select count(*)::int from attendance_students(tests.id('batchB'), current_date)), 2, 'today it has both');
select tests.login('student');
select is_empty($$ select 1 from attendance_students(tests.id('batchB'), current_date) $$, 'a student gets no list');
select tests.login('outsider');
select is_empty($$ select 1 from attendance_students(tests.id('batchB'), current_date) $$, 'nor does another institute');
select tests.logout();

-- Missing values get a clear message
select tests.login('admin');
select throws_ok(format($$ select save_staff(%L, 'E-99', null, current_date, null, null) $$,
  (select m.id from institute_memberships m where m.user_id = tests.id('teacher'))), 'P0001', 'invalid_input', 'staff without a status');
select tests.logout();

-- Exams of a family
insert into exams (institute_id, subject_id, title, opens_at, closes_at, duration_minutes, status) values
  (tests.id('alpha'), tests.id('maths'), 'For A', now(), now() + interval '1 day', 30, 'draft'),
  (tests.id('alpha'), tests.id('maths'), 'For both', now(), now() + interval '1 day', 30, 'draft');
insert into exam_batches (institute_id, exam_id, batch_id)
  select institute_id, id, tests.id('batchA') from exams where institute_id = tests.id('alpha')
  union all select institute_id, id, tests.id('batchB') from exams where institute_id = tests.id('alpha') and title = 'For both';
update exams set status = 'published' where institute_id = tests.id('alpha');
select tests.login('parent');
select results_eq($$ select x.title, b.batch_id from exam_batches b join exams x on x.id = b.exam_id $$,
  $$ values ('For both', tests.id('batchB')) $$, 'a parent reads the batch of the own child only');
select tests.login('outsider');
select is_empty($$ select 1 from exam_batches $$, 'another institute reads none');
select tests.logout();

-- Work to mark
insert into assignments (institute_id, batch_id, course_id, subject_id, title, due_at, max_marks, published_at)
  values (tests.id('alpha'), tests.id('batchB'), tests.id('course'), tests.id('maths'), 'Sums', now() + interval '1 day', 10, now());
insert into assignment_submissions (institute_id, assignment_id, enrollment_id, attempt_no, body, is_late)
  select tests.id('alpha'), a.id, e, n, 'x', false from assignments a, unnest(array[tests.id('e1'), tests.id('e2')]) e, generate_series(1, 2) n where a.institute_id = tests.id('alpha');
insert into assignment_evaluations (institute_id, submission_id, marks)
  select institute_id, id, 5 from assignment_submissions where enrollment_id = tests.id('e2') and attempt_no = 2;
select tests.login('teacher2');
select is(count_unmarked_work(tests.id('alpha')), 1, 'only the newest version without marks waits');
select tests.login('teacher');
select is(count_unmarked_work(tests.id('alpha')), 0, 'and only for the teacher of the batch');
select tests.logout();
select * from finish();
rollback;
