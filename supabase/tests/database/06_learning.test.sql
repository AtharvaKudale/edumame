begin;
\ir helpers.psql
select no_plan();

select tests.login('teacher');
insert into learning_modules (institute_id, course_id, subject_id, title)
  values (tests.id('alpha'), tests.id('course'), tests.id('maths'), 'Algebra');
select tests.keep('mod', (select id from learning_modules));
select throws_ok($$ insert into learning_modules (institute_id, course_id, subject_id, title)
  values (tests.id('alpha'), tests.id('course'), tests.id('physics'), 'X') $$, '42501', null, 'not for a subject of others');
insert into lessons (institute_id, module_id, title, status) values
  (tests.id('alpha'), tests.id('mod'), 'Sets', 'published'), (tests.id('alpha'), tests.id('mod'), 'Hidden', 'draft');
select tests.keep('les', (select id from lessons where title = 'Sets'));
select tests.keep('hid', (select id from lessons where title = 'Hidden'));
select throws_ok($$ insert into learning_resources (institute_id, lesson_id, kind, title, url)
  values (tests.id('alpha'), tests.id('les'), 'link', 'X', 'http://a.test') $$, '23514', null, 'links need https');
select throws_ok($$ insert into learning_resources (institute_id, lesson_id, kind, title, storage_path)
  values (tests.id('alpha'), tests.id('les'), 'file', 'X', tests.id('alpha') || '/' || tests.id('hid') || '/f') $$,
  '23514', null, 'a resource cannot point at another lesson');
insert into learning_resources (institute_id, lesson_id, kind, title, storage_path)
  values (tests.id('alpha'), tests.id('les'), 'file', 'Notes', tests.id('alpha') || '/' || tests.id('les') || '/f');

select tests.login('student');
select is((select count(*)::int from learning_modules), 0, 'an unpublished module is hidden');
select tests.login('teacher');
select throws_ok($$ insert into module_batches (institute_id, module_id, batch_id)
  values (tests.id('alpha'), tests.id('mod'), tests.id('batchB')) $$, '42501', null, 'not to a batch of others');
insert into module_batches (institute_id, module_id, batch_id) values (tests.id('alpha'), tests.id('mod'), tests.id('batchA'));
select tests.login('student');
select results_eq($$ select title from lessons $$, array['Sets'], 'a student sees published lessons only');
select is((select count(*)::int from learning_resources), 1, 'and their resources');
select lives_ok($$ select set_lesson_done(tests.id('les'), true) $$, 'a lesson is marked done');
select throws_ok($$ select set_lesson_done(tests.id('hid'), true) $$, 'P0001', 'not_found', 'not a hidden lesson');
select tests.login('student2');
select is((select count(*)::int from lessons), 0, 'another batch sees nothing');
select is((select count(*)::int from learning_resources), 0, 'and no resource');
select throws_ok($$ select set_lesson_done(tests.id('les'), true) $$, 'P0001', 'not_found', 'and cannot mark it');
select tests.login('teacher');
select results_eq($$ select completed, lessons from batch_progress(tests.id('batchA')) $$, $$ values (1, 1) $$, 'the teacher sees progress');
select tests.login('teacher2');
select is((select count(*)::int from batch_progress(tests.id('batchA'))), 0, 'a teacher of another batch does not');

-- Assignments
select tests.login('teacher');
insert into assignments (institute_id, batch_id, subject_id, title, due_at, max_marks, published_at) values
  (tests.id('alpha'), tests.id('batchA'), tests.id('maths'), 'Open', now() + interval '1 day', 10, now()),
  (tests.id('alpha'), tests.id('batchA'), tests.id('maths'), 'Closed', now() - interval '1 day', 10, now()),
  (tests.id('alpha'), tests.id('batchA'), tests.id('maths'), 'Draft', now() + interval '1 day', 10, null);
select throws_ok($$ insert into assignments (institute_id, batch_id, subject_id, title, due_at, max_marks)
  values (tests.id('alpha'), tests.id('batchB'), tests.id('maths'), 'X', now(), 10) $$, '42501', null, 'not for another batch');
select tests.keep('open', (select id from assignments where title = 'Open'));
select tests.keep('closed', (select id from assignments where title = 'Closed'));
select tests.keep('draft', (select id from assignments where title = 'Draft'));
select tests.login('student');
select is((select count(*)::int from assignments), 2, 'a draft is hidden');
select throws_ok($$ select submit_assignment(tests.id('draft'), 'x', null, null) $$, 'P0001', 'not_found', 'a draft takes no work');
select throws_ok($$ select submit_assignment(tests.id('closed'), 'x', null, null) $$, 'P0001', 'window_closed', 'nor after the due date');
select throws_ok($$ select submit_assignment(tests.id('open'), ' ', null, null) $$, 'P0001', 'invalid_input', 'empty work is refused');
select throws_ok($$ select submit_assignment(tests.id('open'), null, 'other/path', 'f') $$, 'P0001', 'invalid_input', 'a foreign file is refused');
select tests.login('parent');
select results_eq($$ select title from assignments order by title $$, array['Closed', 'Open'], 'a parent sees published assignments of the child');
select is((select count(*)::int from list_handed_in(array[tests.id('open')])), 0, 'and that nothing was handed in');
select throws_ok($$ select submit_assignment(tests.id('open'), 'x', null, null) $$, 'P0001', null, 'but cannot hand in');
select tests.login('student');
select lives_ok($$ select submit_assignment(tests.id('open'), 'First', null, null) $$, 'work is handed in');
select is((select count(*)::int from list_handed_in(array[tests.id('open')])), 1, 'a student sees that it is');
select tests.login('parent');
select is((select count(*)::int from list_handed_in(array[tests.id('open'), tests.id('closed')])), 1, 'and so does the parent');
select is((select count(*)::int from assignment_submissions) + (select count(*)::int from assignment_evaluations), 0,
  'who cannot read the work or the marks');
select tests.login('student2');
select is((select count(*)::int from list_handed_in(array[tests.id('open')])), 0, 'another family learns nothing');
select tests.login('student');
select tests.keep('sub1', submit_assignment(tests.id('open'), 'Second', null, null));
select is((select max(attempt_no) from assignment_submissions), 2, 'a new version is kept beside the old one');
select tests.login('student2');
select throws_ok($$ select submit_assignment(tests.id('open'), 'x', null, null) $$, 'P0001', 'not_found', 'not for another batch');
select is((select count(*)::int from assignment_submissions), 0, 'nor is the work visible');
select throws_ok($$ select evaluate_submission(tests.id('sub1'), 5, '', true) $$, 'P0001', 'not_found', 'a student cannot mark');
select tests.login('teacher2');
select throws_ok($$ select evaluate_submission(tests.id('sub1'), 5, '', true) $$, 'P0001', 'not_found', 'nor another teacher');
select tests.login('teacher');
select throws_ok($$ select evaluate_submission(tests.id('sub1'), 11, '', true) $$, 'P0001', 'invalid_input', 'marks stay within the maximum');
select throws_ok($$ select evaluate_submission((select id from assignment_submissions where attempt_no = 1), 5, '', true) $$,
  'P0001', 'invalid_state', 'only the newest version is marked');
select lives_ok($$ select evaluate_submission(tests.id('sub1'), 7.5, 'Good', false) $$, 'marks are saved');
select throws_ok($$ update assignments set max_marks = 5 where title = 'Open' $$, 'P0001', 'invalid_state', 'the maximum is fixed now');
select tests.login('student');
select is((select count(*)::int from assignment_evaluations), 0, 'unpublished marks are hidden');
select throws_ok($$ select submit_assignment(tests.id('open'), 'Third', null, null) $$, 'P0001', 'invalid_state', 'marked work is final');
select tests.login('teacher');
select lives_ok($$ select evaluate_submission(tests.id('sub1'), 8, 'Good', true) $$, 'marks are published');
select tests.login('student');
select is((select marks from assignment_evaluations), 8.00, 'the student sees them');
select tests.login('outsider');
select is((select count(*)::int from assignments) + (select count(*)::int from learning_modules), 0, 'another institute sees nothing');
select tests.logout();
select * from finish();
rollback;
