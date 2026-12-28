begin;
\ir helpers.psql
select no_plan();

select tests.login('teacher');
insert into question_banks (institute_id, subject_id, name) values (tests.id('alpha'), tests.id('maths'), 'Bank');
select throws_ok($$ insert into question_banks (institute_id, subject_id, name)
  values (tests.id('alpha'), tests.id('physics'), 'X') $$, '42501', null, 'not for a subject of others');
select tests.keep('bank', (select id from question_banks));
select throws_ok($$ select save_question(tests.id('bank'), null, 'single', 'Q', null, 2,
  '[{"body":"a","is_correct":true},{"body":"b","is_correct":true}]', null, null) $$, 'P0001', 'invalid_input', 'one correct option only');
select tests.keep('q1', save_question(tests.id('bank'), null, 'single', '1+1?', 'Sums', 2,
  '[{"body":"1","is_correct":false},{"body":"2","is_correct":true}]', null, 'Count'));
select tests.keep('q2', save_question(tests.id('bank'), null, 'multiple', 'Primes?', null, 3,
  '[{"body":"2","is_correct":true},{"body":"3","is_correct":true},{"body":"4","is_correct":false}]', null, null));
select tests.keep('q3', save_question(tests.id('bank'), null, 'short', 'Why?', null, 5, null, 'Because', null));
select tests.keep('o1ok', (select id from question_options where question_id = tests.id('q1') and body = '2'));
select tests.keep('o1no', (select id from question_options where question_id = tests.id('q1') and body = '1'));
select tests.keep('o2a', (select id from question_options where question_id = tests.id('q2') and body = '2'));

insert into exams (institute_id, subject_id, title, opens_at, closes_at, duration_minutes, max_attempts, pass_marks)
  values (tests.id('alpha'), tests.id('maths'), 'Test', now() - interval '1 hour', now() + interval '1 hour', 30, 2, 4);
select tests.keep('exam', (select id from exams));
select throws_ok($$ select publish_exam(tests.id('exam')) $$, 'P0001', 'invalid_state', 'an empty exam is not published');
insert into exam_questions (institute_id, exam_id, question_id, marks, negative_marks) values
  (tests.id('alpha'), tests.id('exam'), tests.id('q1'), 2, 0.5),
  (tests.id('alpha'), tests.id('exam'), tests.id('q2'), 3, 1),
  (tests.id('alpha'), tests.id('exam'), tests.id('q3'), 5, 0);
select throws_ok($$ insert into exam_batches (institute_id, exam_id, batch_id)
  values (tests.id('alpha'), tests.id('exam'), tests.id('batchB')) $$, '42501', null, 'not for a batch of others');
insert into exam_batches (institute_id, exam_id, batch_id) values (tests.id('alpha'), tests.id('exam'), tests.id('batchA'));
select tests.login('student');
select is((select count(*)::int from exams), 0, 'a draft exam is hidden');
select tests.login('parent');
select is((select count(*)::int from exams), 0, 'from a parent too');
select tests.login('student');
select throws_ok($$ select start_exam_attempt(tests.id('exam')) $$, 'P0001', 'not_found', 'and cannot start');
select tests.login('teacher2');
select throws_ok($$ select publish_exam(tests.id('exam')) $$, 'P0001', 'not_found', 'another teacher cannot publish');
select tests.login('teacher');
select lives_ok($$ select publish_exam(tests.id('exam')) $$, 'the exam is published');
select throws_ok($$ delete from exam_questions $$, 'P0001', 'invalid_state', 'and locked');
update exams set title = 'X';
select is((select title from exams), 'Test', 'its details too');
select tests.keep('eq1', (select id from exam_questions where question_id = tests.id('q1')));
select tests.keep('eq2', (select id from exam_questions where question_id = tests.id('q2')));
select tests.keep('eq3', (select id from exam_questions where question_id = tests.id('q3')));

-- Taking the exam
select tests.login('student');
select is((select count(*)::int from exams), 1, 'an eligible student sees the exam');
select is((select count(*)::int from questions) + (select count(*)::int from question_options)
  + (select count(*)::int from question_answer_keys) + (select count(*)::int from exam_questions), 0, 'but no question, option or key');
select tests.keep('att', start_exam_attempt(tests.id('exam')));
select is(start_exam_attempt(tests.id('exam')), tests.id('att'), 'starting again resumes the attempt');
select is(jsonb_array_length(get_attempt_paper(tests.id('att')) -> 'questions'), 3, 'the paper has the questions');
select ok(get_attempt_paper(tests.id('att'))::text !~ 'correct|model_answer|explanation|Because|Count', 'the paper has no key');
select lives_ok($$ select save_exam_answer(tests.id('att'), tests.id('eq1'), array[tests.id('o1ok')], null) $$, 'an answer is saved');
select throws_ok($$ select save_exam_answer(tests.id('att'), tests.id('eq1'), array[tests.id('o1ok'), tests.id('o1no')], null) $$,
  'P0001', 'invalid_input', 'one option for a single choice');
select throws_ok($$ select save_exam_answer(tests.id('att'), tests.id('eq1'), array[tests.id('o2a')], null) $$,
  'P0001', 'invalid_input', 'no option of another question');
select lives_ok($$ select save_exam_answer(tests.id('att'), tests.id('eq2'), array[tests.id('o2a')], null) $$, 'a partial choice is saved');
select lives_ok($$ select save_exam_answer(tests.id('att'), tests.id('eq3'), null, 'My reason') $$, 'text is saved');
select is((select count(*)::int from exam_answers), 0, 'answers are not readable from the table');
select throws_ok($$ select get_attempt_review(tests.id('att')) $$, 'P0001', 'not_permitted', 'no review before the results');
select tests.login('student2');
select throws_ok($$ select start_exam_attempt(tests.id('exam')) $$, 'P0001', 'not_found', 'another batch cannot start');
select throws_ok($$ select get_attempt_paper(tests.id('att')) $$, 'P0001', 'not_found', 'nor read a foreign paper');
select throws_ok($$ select save_exam_answer(tests.id('att'), tests.id('eq1'), null, null) $$, 'P0001', 'not_found', 'nor write to it');
select tests.login('parent');
select results_eq($$ select title from exams $$, array['Test'], 'a parent sees the exam of the child');
select is((select count(*)::int from questions) + (select count(*)::int from question_options)
  + (select count(*)::int from question_answer_keys) + (select count(*)::int from exam_questions)
  + (select count(*)::int from exam_attempts) + (select count(*)::int from exam_answers), 0, 'but no question, key, attempt or answer');
select throws_ok($$ select start_exam_attempt(tests.id('exam')) $$, 'P0001', null, 'and cannot start it');
select throws_ok($$ select get_attempt_paper(tests.id('att')) $$, 'P0001', 'not_found', 'nor can a parent');
select tests.login('student');
select lives_ok($$ select submit_exam_attempt(tests.id('att')) $$, 'the attempt is handed in');
select lives_ok($$ select submit_exam_attempt(tests.id('att')) $$, 'a repeat is harmless');
select throws_ok($$ select save_exam_answer(tests.id('att'), tests.id('eq1'), null, null) $$, 'P0001', 'window_closed', 'no change afterwards');
select is((select count(*)::int from exam_evaluations), 0, 'marks stay hidden');

-- Second attempt runs out of time.
select tests.keep('att2', start_exam_attempt(tests.id('exam')));
select lives_ok($$ select save_exam_answer(tests.id('att2'), tests.id('eq1'), array[tests.id('o1no')], null) $$, 'the second attempt saves');
select tests.logout();
update exam_attempts set expires_at = now() - interval '1 second' where id = tests.id('att2');
select tests.login('student');
select throws_ok($$ select save_exam_answer(tests.id('att2'), tests.id('eq1'), array[tests.id('o1ok')], null) $$, 'P0001', 'window_closed', 'the server refuses late answers');
select tests.logout();
select is(app.close_expired_attempts(), 1, 'the job closes it');
select is((select status from exam_attempts where id = tests.id('att2')), 'evaluated', 'with nothing left to mark');
select tests.login('student');
select throws_ok($$ select start_exam_attempt(tests.id('exam')) $$, 'P0001', 'limit_exceeded', 'no third attempt');

-- Evaluation
select tests.login('teacher2');
select is((select count(*)::int from exam_attempts), 0, 'another teacher sees no attempt');
select tests.login('teacher');
select results_eq($$ select e.marks from exam_evaluations e join exam_answers n on n.id = e.answer_id
  where n.attempt_id = tests.id('att') order by e.marks $$, $$ values (-1.00), (2.00) $$, 'objective answers are marked, with negative marks');
select tests.keep('ans3', (select id from exam_answers where attempt_id = tests.id('att') and exam_question_id = tests.id('eq3')));
select throws_ok($$ select publish_results(tests.id('exam')) $$, 'P0001', 'invalid_state', 'no results before closing');
select tests.logout();
update exams set opens_at = now() - interval '2 hours', closes_at = now() - interval '1 minute';
select tests.login('teacher');
select throws_ok($$ select publish_results(tests.id('exam')) $$, 'P0001', 'invalid_state', 'nor with unmarked answers');
select throws_ok($$ select evaluate_answer(tests.id('ans3'), 6, null) $$, 'P0001', 'invalid_input', 'marks stay within the maximum');
select lives_ok($$ select evaluate_answer(tests.id('ans3'), 4.5, 'Fine') $$, 'text is marked by hand');
select tests.login('student');
select throws_ok($$ select evaluate_answer(tests.id('ans3'), 5, null) $$, 'P0001', 'not_found', 'a student cannot mark');
select is((select count(*)::int from exam_results), 0, 'no result yet');
select tests.login('teacher');
select is(publish_results(tests.id('exam')), 1, 'results are published');
select throws_ok($$ select evaluate_answer(tests.id('ans3'), 1, null) $$, 'P0001', 'invalid_state', 'and locked');
select tests.login('parent');
select results_eq($$ select total_marks, max_marks, is_passed from exam_results $$, $$ values (5.50, 10.00, true) $$, 'a parent sees the best attempt');
select is((select title from exams), 'Test', 'with the title of the exam');
select tests.login('student2');
select is((select count(*)::int from exam_results), 0, 'another student does not');
select tests.login('student');
select ok(get_attempt_review(tests.id('att'))::text ~ 'Because', 'the student reviews the marked paper');

-- Versions
select tests.login('teacher');
select isnt(save_question(tests.id('bank'), tests.id('q3'), 'short', 'Why now?', null, 5, null, null, null), tests.id('q3'),
  'editing a used question makes a new version');
select is((select prompt from questions where id = tests.id('q3')), 'Why?', 'and keeps the old one');
select throws_ok($$ select reopen_results(tests.id('exam'), '') $$, 'P0001', 'invalid_input', 'reopening needs a reason');
select lives_ok($$ select reopen_results(tests.id('exam'), 'Wrong key') $$, 'results can be reopened');
select tests.login('student');
select is((select count(*)::int from exam_results), 0, 'they disappear again');
select tests.login('outsider');
select is((select count(*)::int from exams) + (select count(*)::int from questions), 0, 'another institute sees nothing');
select tests.logout();
select * from finish();
rollback;
