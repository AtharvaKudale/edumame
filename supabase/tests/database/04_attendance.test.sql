begin;
\ir helpers.psql
select no_plan();

-- Timetable: the teacher holds Maths in batch A, teacher2 Maths in batch B.
select tests.login('admin');
insert into timetables (institute_id, batch_id, effective_from) values
  (tests.id('alpha'), tests.id('batchA'), current_date - 30), (tests.id('alpha'), tests.id('batchB'), current_date - 30);
select tests.keep('ttA', (select id from timetables where batch_id = tests.id('batchA')));
select tests.keep('ttB', (select id from timetables where batch_id = tests.id('batchB')));
select throws_ok($$ select publish_timetable(tests.id('ttA')) $$, 'P0001', 'invalid_state', 'an empty timetable is not published');
insert into timetable_entries (institute_id, timetable_id, weekday, starts_at, ends_at, subject_id, staff_id, room) values
  (tests.id('alpha'), tests.id('ttA'), extract(isodow from current_date), '09:00', '10:00', tests.id('maths'), tests.id('staff:teacher'), 'R1');
select throws_ok($$ insert into timetable_entries (institute_id, timetable_id, weekday, starts_at, ends_at, subject_id, staff_id)
  values (tests.id('alpha'), tests.id('ttA'), extract(isodow from current_date), '09:30', '10:30', tests.id('maths'), tests.id('staff:teacher')) $$,
  '23P01', null, 'a batch has one class at a time');
select lives_ok($$ select publish_timetable(tests.id('ttA')) $$, 'a valid timetable is published');
select throws_ok($$ delete from timetable_entries where timetable_id = tests.id('ttA') $$, 'P0001', 'invalid_state', 'a published timetable is frozen');
insert into timetable_entries (institute_id, timetable_id, weekday, starts_at, ends_at, subject_id, staff_id, room) values
  (tests.id('alpha'), tests.id('ttB'), extract(isodow from current_date), '09:30', '10:30', tests.id('maths'), tests.id('staff:teacher2'), 'r1 ');
select throws_ok($$ select publish_timetable(tests.id('ttB')) $$, 'P0001', 'duplicate', 'a room clash is refused');
update timetable_entries set room = 'R2', staff_id = tests.id('staff:teacher') where timetable_id = tests.id('ttB');
select throws_ok($$ select publish_timetable(tests.id('ttB')) $$, 'P0001', 'invalid_state', 'the teacher must hold the subject');
select tests.keep('entry', (select id from timetable_entries where timetable_id = tests.id('ttA')));

select tests.login('teacher');
select is((select count(*)::int from timetables), 1, 'a teacher sees published timetables of the assigned batch');
select throws_ok($$ select publish_timetable(tests.id('ttB')) $$, 'P0001', 'not_found', 'a teacher cannot publish');
select is((select count(*)::int from list_attendance_classes(tests.id('alpha'), current_date)), 1, 'the class of today is listed');
select tests.login('student2');
select is((select count(*)::int from list_timetable(tests.id('alpha'), current_date)), 0, 'another batch stays hidden');
select tests.login('parent');
select is((select count(*)::int from list_timetable(tests.id('alpha'), current_date)), 1, 'a parent sees the timetable of the child');
select tests.login('outsider');
select is((select count(*)::int from list_timetable(tests.id('alpha'), current_date)), 0, 'another institute sees no timetable');

-- Recording
select tests.login('teacher');
select throws_ok($$ select save_attendance(tests.id('batchB'), tests.id('maths'), current_date, '[]') $$,
  'P0001', 'not_permitted', 'not for another batch');
select throws_ok($$ select save_attendance(tests.id('batchA'), tests.id('physics'), current_date, '[]') $$,
  'P0001', 'not_permitted', 'not for another subject');
select throws_ok($$ select save_attendance(tests.id('batchA'), tests.id('maths'), current_date + 2, '[]') $$,
  'P0001', 'invalid_input', 'not for the future');
select throws_ok($$ select save_attendance(tests.id('batchA'), tests.id('maths'), current_date, '[]', tests.id('entry')) $$,
  'P0001', 'invalid_input', 'every student needs a status');
select throws_ok($$ select save_attendance(tests.id('batchA'), tests.id('maths'), current_date,
  jsonb_build_array(jsonb_build_object('enrollment_id', tests.id('e2'), 'status', 'present')), tests.id('entry')) $$,
  'P0001', 'invalid_input', 'a student of another batch is refused');
select lives_ok($$ select save_attendance(tests.id('batchA'), tests.id('maths'), current_date,
  jsonb_build_array(jsonb_build_object('enrollment_id', tests.id('e1'), 'status', 'present')), tests.id('entry'), false) $$, 'a draft is saved');
select tests.login('student');
select is((select count(*)::int from attendance_records), 0, 'a draft is hidden from the student');
select tests.login('teacher');
select lives_ok($$ select save_attendance(tests.id('batchA'), tests.id('maths'), current_date,
  jsonb_build_array(jsonb_build_object('enrollment_id', tests.id('e1'), 'status', 'present')), tests.id('entry')) $$, 'attendance is submitted');
select is((select count(*)::int from attendance_sessions), 1, 'saving twice keeps one session');
select throws_ok($$ select save_attendance(tests.id('batchA'), tests.id('maths'), current_date,
  jsonb_build_array(jsonb_build_object('enrollment_id', tests.id('e1'), 'status', 'absent')), tests.id('entry')) $$,
  'P0001', 'invalid_input', 'a change after submission needs a reason');
select lives_ok($$ select save_attendance(tests.id('batchA'), tests.id('maths'), current_date,
  jsonb_build_array(jsonb_build_object('enrollment_id', tests.id('e1'), 'status', 'absent')), tests.id('entry'), true, 'Wrong tick') $$, 'a change inside the window is allowed');
select is((select from_status || '>' || to_status from attendance_corrections), 'present>absent', 'the change is recorded');
select throws_ok($$ update attendance_records set status = 'present' $$, '42501', null, 'records cannot be written directly');

select tests.logout();
update attendance_sessions set submitted_at = now() - interval '3 days';
select tests.login('teacher');
select throws_ok($$ select save_attendance(tests.id('batchA'), tests.id('maths'), current_date,
  jsonb_build_array(jsonb_build_object('enrollment_id', tests.id('e1'), 'status', 'late')), tests.id('entry'), true, 'Late edit') $$,
  'P0001', 'window_closed', 'the teacher cannot edit after the window');
select tests.login('admin');
select lives_ok($$ select save_attendance(tests.id('batchA'), tests.id('maths'), current_date,
  jsonb_build_array(jsonb_build_object('enrollment_id', tests.id('e1'), 'status', 'late')), tests.id('entry'), true, 'Checked with teacher') $$, 'an administrator can');

-- Reading
select tests.login('student');
select is((select status from attendance_records), 'late', 'a student reads the own record');
select is((select late from attendance_totals), 1, 'totals follow the same access');
select tests.login('parent');
select is((select count(*)::int from attendance_records), 1, 'a parent reads the record of the child');
select tests.login('student2');
select is((select count(*)::int from attendance_records), 0, 'another student sees nothing');
select tests.login('teacher2');
select is((select count(*)::int from attendance_records), 0, 'a teacher of another batch sees nothing');
select tests.login('accountant');
select is((select count(*)::int from attendance_sessions), 0, 'an accountant sees no attendance');
select tests.login('outsider');
select is((select count(*)::int from attendance_sessions), 0, 'another institute sees nothing');

-- Calendar
select tests.login('admin');
insert into academic_events (institute_id, title, kind, starts_on, ends_on, audience, published_at) values
  (tests.id('alpha'), 'Staff meeting', 'event', current_date, current_date, 'staff', now()),
  (tests.id('alpha'), 'Draft', 'event', current_date, current_date, 'everyone', null),
  (tests.id('alpha'), 'Holiday', 'holiday', current_date - 1, current_date - 1, 'everyone', now());
select tests.login('student');
select results_eq($$ select title from academic_events $$, array['Holiday'], 'families see published events for everyone');
select tests.login('teacher');
select is((select count(*)::int from academic_events), 2, 'staff also see staff events');
select throws_ok($$ insert into academic_events (institute_id, title, kind, starts_on, ends_on)
  values (tests.id('alpha'), 'X', 'event', current_date, current_date) $$, '42501', null, 'a teacher cannot add events');
select throws_ok($$ select save_attendance(tests.id('batchA'), tests.id('maths'), current_date - 1,
  jsonb_build_array(jsonb_build_object('enrollment_id', tests.id('e1'), 'status', 'present'))) $$,
  'P0001', 'invalid_state', 'no attendance on a holiday');
select tests.logout();
select * from finish();
rollback;
