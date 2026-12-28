begin;
\ir helpers.psql
select no_plan();

insert into attendance_sessions (institute_id, batch_id, subject_id, held_on, status, submitted_at)
  values (tests.id('alpha'), tests.id('batchA'), tests.id('maths'), current_date, 'submitted', now()),
         (tests.id('alpha'), tests.id('batchB'), tests.id('physics'), current_date, 'submitted', now());
insert into attendance_records (institute_id, session_id, enrollment_id, status)
  select s.institute_id, s.id, e.id, 'late' from attendance_sessions s join enrollments e on e.batch_id = s.batch_id;
insert into enquiries (institute_id, prospect_name, phone, source) values (tests.id('alpha'), 'P', '9000000001', 'walk_in');

create function tests.attendance(p_institute text) returns int language sql as
  $$ select count(*)::int from report_attendance(tests.id(p_institute), current_date - 1, current_date + 1) $$;
grant execute on function tests.attendance(text) to public;

select tests.login('admin');
select ok(tests.attendance('alpha') >= 2, 'an administrator reports on every batch');
select is((select min(percentage) from report_attendance(tests.id('alpha'), current_date - 1, current_date + 1)), 100.0, 'late counts as attended');
select is((select sum(enquiries)::int from report_enquiries(tests.id('alpha'), current_date - 1, current_date + 1)), 1, 'enquiries are counted');
select is(tests.attendance('beta'), 0, 'another institute is closed');
select tests.login('teacher');
select is((select count(distinct batch_name)::int from report_attendance(tests.id('alpha'), current_date - 1, current_date + 1)), 1, 'a teacher sees assigned batches');
select is((select count(*)::int from report_enquiries(tests.id('alpha'), current_date - 1, current_date + 1)), 0, 'and no enquiries');
select is((select count(*)::int from report_dues(tests.id('alpha'))), 0, 'and no fees');
select tests.login('accountant');
select is(tests.attendance('alpha'), 0, 'an accountant sees no attendance');
select tests.login('student');
select is(tests.attendance('alpha'), 0, 'a student runs no report');
select is((select count(*)::int from report_exams(tests.id('alpha'), current_date - 1, current_date + 1)), 0, 'nor an exam report');
select is((select outstanding from get_fee_totals(tests.id('alpha'))), 0.0, 'and gets no totals');
select tests.logout();
select * from finish();
rollback;
