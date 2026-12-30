begin;
\ir helpers.psql
select no_plan();

select tests.login('teacher');
insert into learning_modules (institute_id, course_id, subject_id, title)
  values (tests.id('alpha'), tests.id('course'), tests.id('maths'), 'Algebra');
select tests.keep('mod', (select id from learning_modules));
insert into lessons (institute_id, module_id, title, status, position, available_from) values
  (tests.id('alpha'), tests.id('mod'), 'Sets', 'published', 1, null),
  (tests.id('alpha'), tests.id('mod'), 'Opened', 'published', 2, now() - interval '1 hour'),
  (tests.id('alpha'), tests.id('mod'), 'Later', 'published', 3, now() + interval '1 day');
insert into module_batches (institute_id, module_id, batch_id) values (tests.id('alpha'), tests.id('mod'), tests.id('batchA'));
select tests.keep('les', (select id from lessons where title = 'Sets'));
select tests.keep('later', (select id from lessons where title = 'Later'));

-- Practice questions
select tests.keep('q1', save_lesson_question(null, tests.id('les'), 1, 'Two plus two?', array['3', '4'], array[2], 'Count it'));
select tests.keep('q2', save_lesson_question(null, tests.id('les'), 2, 'Even numbers?', array['1', '2', '4'], array[3, 2, 2], null));
select tests.keep('q3', save_lesson_question(null, tests.id('later'), 1, 'Early?', array['yes', 'no'], array[1], null));
select results_eq($$ select correct from lesson_question_keys where question_id = tests.id('q2') $$, $$ values (array[2, 3]) $$,
  'the key is sorted and has no repeats');
select is((select is_multiple from lesson_questions where id = tests.id('q2')), true, 'several right options make it multiple');
select throws_ok($$ select save_lesson_question(null, tests.id('les'), 1, 'X', array['a', 'b'], '{}', null) $$,
  'P0001', 'invalid_input', 'a question needs a right option');
select throws_ok($$ select save_lesson_question(null, tests.id('les'), 1, 'X', array['a', 'b'], array[3], null) $$,
  'P0001', 'invalid_input', 'the right option must exist');
select throws_ok($$ select save_lesson_question(null, tests.id('les'), 1, 'X', array['a'], array[1], null) $$,
  'P0001', 'invalid_input', 'one option is not a question');
select throws_ok($$ select save_lesson_question(tests.id('q1'), tests.id('later'), 1, 'X', array['a', 'b'], array[1], null) $$,
  'P0001', 'not_found', 'a question stays in its lesson');
select throws_ok($$ insert into lesson_questions (institute_id, lesson_id, prompt, options)
  values (tests.id('alpha'), tests.id('les'), 'X', array['a', 'b']) $$, '42501', null, 'only the function adds questions');
select throws_ok($$ select check_lesson_quiz(tests.id('les'), '{"x": [1]}') $$, 'P0001', 'not_found', 'a teacher does not take the quiz');

select tests.login('student');
select results_eq($$ select title from lessons order by position $$, array['Sets', 'Opened'], 'a lesson for later is hidden');
select is((select count(*)::int from lesson_questions), 2, 'a student sees the questions of open lessons');
select is((select count(*)::int from lesson_question_keys), 0, 'but never the key');
select throws_ok($$ select set_lesson_done(tests.id('later'), true) $$, 'P0001', 'not_found', 'nor marks a hidden lesson');
select throws_ok($$ select check_lesson_quiz(tests.id('later'), jsonb_build_object(tests.id('q3'), array[1])) $$,
  'P0001', 'not_found', 'nor takes its quiz');
select throws_ok($$ select save_lesson_question(null, tests.id('les'), 1, 'X', array['a', 'b'], array[1], null) $$,
  'P0001', 'not_found', 'nor writes questions');
select throws_ok($$ select check_lesson_quiz(tests.id('les'), '{}') $$, 'P0001', 'invalid_input', 'an empty try does not count');
select throws_ok($$ select check_lesson_quiz(tests.id('les'), jsonb_build_object(tests.id('q1'), array['x'])) $$,
  'P0001', 'invalid_input', 'an answer is a number');
select results_eq($$ select is_correct, correct, explanation from check_lesson_quiz(tests.id('les'),
  jsonb_build_object(tests.id('q1'), array[2], tests.id('q2'), array[2])) $$,
  $$ values (true, array[2], 'Count it'), (false, array[2, 3], null::text) $$, 'a part of the right options is wrong');
select results_eq($$ select is_correct from check_lesson_quiz(tests.id('les'),
  jsonb_build_object(tests.id('q1'), array[2], tests.id('q2'), array[3, 2])) $$, array[true, true], 'the order does not matter');
select results_eq($$ select is_correct from check_lesson_quiz(tests.id('les'), jsonb_build_object(tests.id('q1'), 2)) $$,
  array[false, false], 'a missing or odd answer is wrong');
select results_eq($$ select attempts, best_percent, last_percent from lesson_quiz_results $$,
  $$ values (3, 100.00, 0.00) $$, 'the best and the latest try are kept');
select throws_ok($$ update lesson_quiz_results set best_percent = 100 $$, '42501', null, 'a student cannot change them');
select lives_ok($$ select set_lesson_done(tests.id('les'), true) $$, 'an open lesson is marked done');
select is((select count(*)::int from lesson_participation(tests.id('les'))), 0, 'a student sees no participation list');
select tests.login('student2');
select is((select count(*)::int from lesson_questions) + (select count(*)::int from lesson_quiz_results), 0, 'another batch sees nothing');
select throws_ok($$ select check_lesson_quiz(tests.id('les'), jsonb_build_object(tests.id('q1'), array[2])) $$,
  'P0001', 'not_found', 'nor takes the quiz');
select tests.login('parent');
select is((select count(*)::int from lesson_questions), 0, 'a parent does not see lessons');

select tests.login('teacher');
select results_eq($$ select student_name, completed_at is not null, quiz_attempts, quiz_best from lesson_participation(tests.id('les')) $$,
  $$ values ('Student One', true, 3, 100.00) $$, 'the teacher sees who took part');
select is((select sum(lessons)::int from batch_progress(tests.id('batchA'))), 2, 'progress leaves out lessons for later');
select tests.login('admin');
select is((select count(*)::int from lesson_participation(tests.id('les'))), 1, 'so does an administrator');
select tests.login('teacher2');
select is((select count(*)::int from lesson_participation(tests.id('les'))), 0, 'a teacher of another batch does not');
select tests.login('outsider');
select is((select count(*)::int from lesson_participation(tests.id('les'))) + (select count(*)::int from lesson_questions)
  + (select count(*)::int from lesson_question_keys) + (select count(*)::int from lesson_quiz_results), 0, 'nor another institute');
delete from lesson_questions;
select tests.login('teacher');
select is((select count(*)::int from lesson_questions), 3, 'which cannot remove questions either');
delete from lesson_questions where id = tests.id('q2');
select is((select count(*)::int from lesson_question_keys where question_id = tests.id('q2')), 0, 'the key goes with its question');

-- Notices about lessons
select tests.logout();
select app.notify_new_lessons();
select app.notify_new_lessons();
select results_eq($$ select user_id, title, body from notifications where dedupe_key like 'lesson:%' $$,
  $$ values (tests.id('student'), '2 new lessons in Algebra', 'Sets, Opened') $$, 'one notice for the students, sent once');
update lessons set available_from = now() where id = tests.id('later');
select app.notify_new_lessons();
select is((select link from notifications where title = 'New lesson in Algebra'), '/learning/lessons/' || tests.id('later'),
  'a lesson is announced when it opens');

-- Work returned for correction
select tests.login('teacher');
insert into assignments (institute_id, batch_id, subject_id, title, due_at, max_marks, published_at) values
  (tests.id('alpha'), tests.id('batchA'), tests.id('maths'), 'Essay', now() + interval '20 hours', 10, now()),
  (tests.id('alpha'), tests.id('batchA'), tests.id('maths'), 'Sums', now() + interval '20 hours', 10, now());
select tests.keep('essay', (select id from assignments where title = 'Essay'));
select tests.keep('sums', (select id from assignments where title = 'Sums'));
select tests.login('student');
select tests.keep('w1', submit_assignment(tests.id('essay'), 'First', null, null));
select throws_ok($$ select return_submission(tests.id('w1'), 'x') $$, 'P0001', 'not_found', 'a student cannot return work');
select tests.login('teacher2');
select throws_ok($$ select return_submission(tests.id('w1'), 'x') $$, 'P0001', 'not_found', 'nor another teacher');
select tests.login('teacher');
select throws_ok($$ select return_submission(tests.id('w1'), '  ') $$, 'P0001', 'invalid_input', 'a comment is needed');
select lives_ok($$ select return_submission(tests.id('w1'), 'Add the last step') $$, 'work is returned');
select throws_ok($$ select return_submission(tests.id('w1'), 'Again') $$, 'P0001', 'invalid_state', 'once');
select tests.logout();
update assignments set due_at = now() - interval '1 minute' where id = tests.id('essay');
select tests.login('student2');
select is((select count(*)::int from assignment_returns), 0, 'another family does not see it');
select tests.login('student');
select is((select comment from assignment_returns), 'Add the last step', 'the student sees what to correct');
select tests.keep('w2', submit_assignment(tests.id('essay'), 'Second', null, null));
select is((select is_late from assignment_submissions where id = tests.id('w2')), false, 'corrected work is not late');
select throws_ok($$ select submit_assignment(tests.id('essay'), 'Third', null, null) $$, 'P0001', 'window_closed', 'and closes the task again');
select tests.login('teacher');
select throws_ok($$ select return_submission(tests.id('w1'), 'Old') $$, 'P0001', 'invalid_state', 'only the newest version is returned');
select lives_ok($$ select evaluate_submission(tests.id('w2'), 9, null, true) $$, 'the new version is marked');
select throws_ok($$ select return_submission(tests.id('w2'), 'Late') $$, 'P0001', 'invalid_state', 'marked work is final');

-- Reminders
select tests.logout();
select app.send_assignment_reminders();
select is((select count(*)::int from notifications where dedupe_key like 'assignment-due:%'), 0, 'no reminder for a new assignment');
update assignments set published_at = now() - interval '2 days' where id = tests.id('sums');
select app.send_assignment_reminders();
select app.send_assignment_reminders();
select set_eq($$ select user_id from notifications where dedupe_key = 'assignment-due:' || tests.id('sums') $$,
  $$ values (tests.id('student')), (tests.id('parent')) $$, 'student and parent are reminded once');
select tests.login('student');
select throws_ok($$ select app.send_assignment_reminders() $$, '42501', null, 'nobody can start the job by hand');
select tests.logout();
select * from finish();
rollback;
