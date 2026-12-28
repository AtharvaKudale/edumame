begin;
\ir helpers.psql
select no_plan();

-- Two branches: batch A with student 1, and batch B with student 2.
insert into branches (institute_id, code, name) values (tests.id('alpha'), 'N', 'North'), (tests.id('alpha'), 'S', 'South');
select tests.keep('north', (select id from branches where code = 'N' and institute_id = tests.id('alpha')));
select tests.keep('south', (select id from branches where code = 'S' and institute_id = tests.id('alpha')));
update batches set branch_id = tests.id('north') where id = tests.id('batchA');
update batches set branch_id = tests.id('south') where id = tests.id('batchB');
delete from enrollments where student_id = tests.id('s2') and batch_id <> tests.id('batchB');
select ok(exists (select 1 from enrollments where student_id = tests.id('s1') and batch_id = tests.id('batchA')), 'student 1 is in the north');
select ok(exists (select 1 from enrollments where student_id = tests.id('s2') and batch_id = tests.id('batchB')), 'student 2 is in the south');
update staff_profiles set branch_id = tests.id('south') where user_id = tests.id('teacher2');

select tests.member('north_manager', 'alpha', 'branch_manager');
select tests.member('new_manager', 'alpha', 'branch_manager');
select tests.member('reception', 'alpha', 'receptionist');
select tests.member('library', 'alpha', 'librarian');
insert into staff_profiles (institute_id, user_id, employee_no, branch_id) values
  (tests.id('alpha'), tests.id('north_manager'), 'NM', tests.id('north')), (tests.id('alpha'), tests.id('new_manager'), 'NW', null);
update staff_profiles set branch_id = tests.id('north') where user_id = tests.id('teacher');

-- Records in both branches
insert into attendance_sessions (institute_id, batch_id, subject_id, held_on, status, submitted_at)
  values (tests.id('alpha'), tests.id('batchA'), tests.id('maths'), current_date, 'submitted', now()),
    (tests.id('alpha'), tests.id('batchA'), tests.id('physics'), current_date, 'draft', null),
    (tests.id('alpha'), tests.id('batchB'), tests.id('maths'), current_date, 'submitted', now());
insert into attendance_records (institute_id, session_id, enrollment_id, status)
  select s.institute_id, s.id, e.id, 'present' from attendance_sessions s join enrollments e on e.batch_id = s.batch_id
  where s.institute_id = tests.id('alpha');
insert into leave_requests (institute_id, student_id, starts_on, ends_on, reason)
  values (tests.id('alpha'), tests.id('s1'), current_date, current_date, 'North leave'),
    (tests.id('alpha'), tests.id('s2'), current_date, current_date, 'South leave');
select tests.keep('leaveN', (select id from leave_requests where reason = 'North leave'));
select tests.keep('leaveS', (select id from leave_requests where reason = 'South leave'));
insert into fee_structures (institute_id, name, course_id, academic_year_id)
  values (tests.id('alpha'), 'Annual', tests.id('course'), tests.id('year'));
insert into student_invoices (institute_id, enrollment_id, fee_structure_id, invoice_no, issued_on, currency, total_amount)
  select institute_id, id, (select id from fee_structures where institute_id = tests.id('alpha')), 'T-' || student_id,
    current_date, 'INR', 100 from enrollments where institute_id = tests.id('alpha');

-- The manager of the north
select tests.login('north_manager');
select results_eq($$ select id from batches $$, $$ values (tests.id('batchA')) $$, 'only the batch of the branch');
select results_eq($$ select id from students $$, $$ values (tests.id('s1')) $$, 'only its student');
select is((select count(*)::int from enrollments), 1, 'only its enrollment');
select results_eq($$ select id from guardians $$, $$ values (tests.id('guardian')) $$, 'the guardian of that student');
select is((select count(*)::int from student_guardians), 1, 'and the link');
select is((select count(*)::int from attendance_sessions), 1, 'submitted attendance of the branch, no draft');
select is((select count(*)::int from attendance_records), 1, 'and its record');
select results_eq($$ select enrollment_id from student_invoices $$, $$ values (tests.id('e1')) $$, 'only invoices of the branch');
select is((select count(*)::int from staff_profiles), 2, 'only staff of the branch');
select is((select count(*)::int from profiles where id = tests.id('teacher')), 1, 'with their names');
select is((select count(*)::int from profiles where id in (tests.id('teacher2'), tests.id('accountant'), tests.id('student2'))), 0, 'and no other names');
select is((select count(*)::int from institute_memberships), 2, 'and only their memberships');
select results_eq($$ select id from leave_requests $$, $$ values (tests.id('leaveN')) $$, 'only leave of the branch');
select throws_ok($$ select decide_leave(tests.id('leaveS'), 'approved') $$, 'P0001', 'not_found', 'no decision for another branch');
select lives_ok($$ select decide_leave(tests.id('leaveN'), 'approved') $$, 'a decision for the own branch');
select throws_ok($$ select set_member_roles(tests.id('north_manager@alpha'), array['administrator']) $$, 'P0001', 'not_found', 'no promotion of oneself');
select throws_ok($$ select save_attendance(tests.id('batchA'), tests.id('maths'), current_date, '[]') $$, 'P0001', 'not_permitted', 'no attendance is taken');
with changed as (update batches set branch_id = tests.id('north') returning 1) select is((select count(*)::int from changed), 0, 'no batch is moved');
select is_empty($$ update staff_profiles set branch_id = tests.id('south') returning 1 $$, 'and no staff record') where has_column_privilege('staff_profiles', 'branch_id', 'update');
select is_empty($$ select 1 from enquiries union all select 1 from student_documents union all select 1 from audit_logs $$, 'nothing outside the role');

select tests.login('new_manager');
select is_empty($$ select 1 from students union all select 1 from batches union all select 1 from student_invoices union all select 1 from guardians $$, 'without a branch a manager sees nothing');

select tests.logout();
update staff_profiles set branch_id = tests.id('south') where user_id = tests.id('north_manager');
select tests.login('north_manager');
select results_eq($$ select id from students $$, $$ values (tests.id('s2')) $$, 'a new branch changes the access at once');
select tests.logout();
update staff_profiles set employment_status = 'left' where user_id = tests.id('north_manager');
select tests.login('north_manager');
select is_empty($$ select 1 from students $$, 'who left sees nothing');

-- Front desk and library
select tests.login('reception');
select lives_ok($$ insert into enquiries (institute_id, prospect_name, phone) values (tests.id('alpha'), 'New Person', '9000000001') $$, 'the front desk records an enquiry');
select is((select count(*)::int from students), 2, 'and finds every student');
select is_empty($$ select 1 from student_invoices union all select 1 from attendance_records union all select 1 from student_documents $$, 'but no fees, attendance or documents');
select is((select count(*)::int from list_admission_owners(tests.id('alpha')) where user_id = tests.id('reception')), 1, 'and can own an enquiry');
select tests.login('library');
select is((select count(*)::int from students), 2, 'the library finds every student');
select is_empty($$ select 1 from student_invoices union all select 1 from guardians union all select 1 from enquiries union all select 1 from attendance_records $$, 'and nothing private about them');

-- The old roles keep their limits
select tests.login('teacher');
select results_eq($$ select id from students $$, $$ values (tests.id('s1')) $$, 'a teacher sees the own students');
select is_empty($$ select 1 from student_invoices $$, 'and no invoices');
select tests.login('parent');
select results_eq($$ select id from students $$, $$ values (tests.id('s1')) $$, 'a parent sees the child');
select tests.login('outsider');
select is_empty($$ select 1 from students where institute_id = tests.id('alpha') $$, 'another institute sees nothing');

select tests.logout();
select * from finish();
rollback;
