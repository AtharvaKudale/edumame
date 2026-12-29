begin;
\ir helpers.psql
select no_plan();
create function pg_temp.answer(p_question text, p_options jsonb) returns jsonb language sql stable security definer as
  $$ select jsonb_build_object(eq.id, p_options) from public.exam_questions eq join public.questions q on q.id = eq.question_id where q.prompt = p_question $$;
grant execute on function pg_temp.answer(text, jsonb) to authenticated;

select tests.login('teacher');
insert into question_banks (institute_id, subject_id, name) values (tests.id('alpha'), tests.id('maths'), 'Bank');
select tests.keep('bank', (select id from question_banks where name = 'Bank'));
select save_question(tests.id('bank'), null, 'single', 'One', null, 2, '[{"body":"a"},{"body":"b","is_correct":true},{"body":"c"}]', null, null);
select save_question(tests.id('bank'), null, 'multiple', 'Many', null, 3, '[{"body":"a","is_correct":true},{"body":"b"},{"body":"c","is_correct":true}]', null, null);
select save_question(tests.id('bank'), null, 'long', 'Essay', null, 5, '[]', 'Model', null);
insert into exams (institute_id, subject_id, title, opens_at, closes_at, duration_minutes, is_on_paper)
  values (tests.id('alpha'), tests.id('maths'), 'Paper', now() - interval '1 hour', now() + interval '1 hour', 60, true),
         (tests.id('alpha'), tests.id('maths'), 'Online', now() - interval '1 hour', now() + interval '1 hour', 60, false);
select tests.keep('paper', (select id from exams where title = 'Paper')), tests.keep('online', (select id from exams where title = 'Online'));
select throws_ok($$ update exams set shuffle_options = true where id = tests.id('paper') $$, '23514', null, 'a paper exam is not shuffled');
insert into exam_batches (institute_id, exam_id, batch_id) select tests.id('alpha'), id, tests.id('batchA') from exams;
insert into exam_questions (institute_id, exam_id, question_id, marks, negative_marks)
  select tests.id('alpha'), tests.id('paper'), id, default_marks, 1 from questions;
insert into exam_questions (institute_id, exam_id, question_id, marks, negative_marks)
  select tests.id('alpha'), tests.id('online'), id, default_marks, 0 from questions where prompt = 'Essay';
select throws_ok($$ select get_answer_sheets(tests.id('paper')) $$, 'P0001', 'not_found', 'a draft has no sheets');
select publish_exam(tests.id('paper')), publish_exam(tests.id('online'));

-- Sheets
select is(jsonb_array_length(get_answer_sheets(tests.id('paper')) -> 'questions'), 2, 'the sheet has the choice questions');
select is(get_answer_sheets(tests.id('paper')) -> 'students' -> 0 ->> 'name', 'Student One', 'and the students of the batch');
select ok(get_answer_sheets(tests.id('paper'))::text not like '%correct%', 'without the key');
select throws_ok($$ select get_answer_sheets(tests.id('online')) $$, 'P0001', 'not_found', 'an online exam has none');
select tests.login('student');
select throws_ok($$ select get_answer_sheets(tests.id('paper')) $$, 'P0001', 'not_found', 'a student gets no sheets');
select throws_ok($$ select start_exam_attempt(tests.id('paper')) $$, 'P0001', 'invalid_state', 'and does not write a paper exam online');
select throws_ok($$ select save_answer_sheet(tests.id('paper'), tests.id('e1'), pg_temp.answer('One', '[2]')) $$, 'P0001', 'not_found', 'or save a sheet');
select tests.login('teacher2');
select throws_ok($$ select save_answer_sheet(tests.id('paper'), tests.id('e1'), pg_temp.answer('One', '[2]')) $$, 'P0001', 'not_found', 'nor does the teacher of another batch');
select tests.login('teacher');
select throws_ok($$ select save_answer_sheet(tests.id('paper'), tests.id('e2'), pg_temp.answer('One', '[2]')) $$, 'P0001', 'not_found', 'a student of another batch is refused');
select throws_ok($$ select save_answer_sheet(tests.id('paper'), tests.id('e1'), jsonb_build_object(gen_random_uuid(), '[2]'::jsonb)) $$, 'P0001', 'invalid_input', 'and a question of another exam');
select throws_ok($$ select save_answer_sheet(tests.id('paper'), tests.id('e1'), pg_temp.answer('Essay', '[1]')) $$, 'P0001', 'invalid_input', 'and a written question');
select tests.keep('attempt', save_answer_sheet(tests.id('paper'), tests.id('e1'), pg_temp.answer('One', '[1, 2]')));
select is((select marks from exam_evaluations), -1::numeric, 'two circles for one answer are wrong');
select lives_ok($$ select save_answer_sheet(tests.id('paper'), tests.id('e1'), pg_temp.answer('Many', '[1, 3]')) $$, 'a second page is added');
select throws_ok($$ select save_answer_sheet(tests.id('paper'), tests.id('e1'), pg_temp.answer('One', '[2]')) $$, 'P0001', 'duplicate', 'a sheet is not overwritten by accident');
select lives_ok($$ select save_answer_sheet(tests.id('paper'), tests.id('e1'), pg_temp.answer('One', '[2]'), true) $$, 'but on purpose');
select is((select sum(marks) from exam_evaluations), 5::numeric, 'both answers are right now');
select is((select status from exam_attempts), 'submitted', 'the essay waits for the teacher');
select is((select count(*)::int from exam_attempts), 1, 'in one attempt');

-- Scan of the essay and pen marks
select tests.keep('essay', (select n.id from exam_answers n join exam_questions eq on eq.id = n.exam_question_id join questions q on q.id = eq.question_id where q.prompt = 'Essay'));
select tests.keep('choice', (select n.id from exam_answers n join exam_questions eq on eq.id = n.exam_question_id join questions q on q.id = eq.question_id where q.prompt = 'One'));
select throws_ok($$ select save_pen_marks(null, tests.id('essay'), 1, '[{}]') $$, 'P0001', 'invalid_state', 'no pen without a file');
insert into storage.objects (bucket_id, name) values ('exam-answers', tests.id('alpha') || '/' || tests.id('attempt') || '/scan');
select throws_ok($$ select attach_paper_scan(tests.id('choice'), tests.id('alpha') || '/' || tests.id('attempt') || '/scan', 'image/png') $$, 'P0001', 'invalid_state', 'a choice question takes no scan');
select throws_ok($$ select attach_paper_scan(tests.id('essay'), tests.id('alpha') || '/' || tests.id('attempt') || '/none', 'image/png') $$, 'P0001', 'invalid_input', 'a scan must exist');
select lives_ok($$ select attach_paper_scan(tests.id('essay'), tests.id('alpha') || '/' || tests.id('attempt') || '/scan', 'image/png') $$, 'the teacher adds the scan');
select lives_ok($$ select save_pen_marks(null, tests.id('essay'), 1, '[{"tool":"tick","color":"red","points":[0.1,0.2]}]') $$, 'and writes on it');
select is(get_marking(null, tests.id('essay')) -> 'pages' -> '1' -> 0 ->> 'tool', 'tick', 'the marks are kept');
select throws_ok($$ select save_pen_marks(null, tests.id('essay'), 0, '[{}]') $$, 'P0001', 'invalid_input', 'there is no page 0');
select throws_ok($$ select * from pen_marks $$, '42501', null, 'the table itself is closed');
select tests.login('teacher2');
select is(get_marking(null, tests.id('essay')), null, 'another teacher sees nothing');
select throws_ok($$ select save_pen_marks(null, tests.id('essay'), 1, '[]') $$, 'P0001', 'not_found', 'and writes nothing');
select is_empty($$ select 1 from storage.objects where bucket_id = 'exam-answers' $$, 'or opens the file');
select tests.login('student');
select is(get_marking(null, tests.id('essay')), null, 'the student waits for the results');
select throws_ok($$ select save_pen_marks(null, tests.id('essay'), 1, '[]') $$, 'P0001', 'not_found', 'and never writes');
select tests.login('teacher');
select evaluate_answer(tests.id('essay'), 4, 'Good');
select tests.logout();
update exams set closes_at = now() - interval '1 second' where id = tests.id('paper');
select tests.login('teacher');
select is(publish_results(tests.id('paper')), 1, 'the results come out');
select throws_ok($$ select save_answer_sheet(tests.id('paper'), tests.id('e1'), pg_temp.answer('One', '[1]'), true) $$, 'P0001', 'invalid_state', 'sheets are closed then');
select throws_ok($$ select save_pen_marks(null, tests.id('essay'), 1, '[]') $$, 'P0001', 'not_found', 'and the pen');
select tests.login('student');
select is((select total_marks from exam_results), 9::numeric, 'the student has 9 marks');
select is(jsonb_array_length(get_marking(null, tests.id('essay')) -> 'pages' -> '1'), 1, 'and sees the pen marks');
select is(get_marking(null, tests.id('essay')) ->> 'can_write', 'false', 'only to read');

-- A photo of a handwritten answer in an online exam
select tests.keep('run', start_exam_attempt(tests.id('online')));
select tests.keep('eq', (get_attempt_paper(tests.id('run')) -> 'questions' -> 0 ->> 'exam_question_id')::uuid);
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('exam-answers', tests.id('alpha') || '/' || tests.id('attempt') || '/x') $$, '42501', null, 'a finished attempt takes no file');
select lives_ok($$ insert into storage.objects (bucket_id, name) values ('exam-answers', tests.id('alpha') || '/' || tests.id('run') || '/photo') $$, 'a running one does');
select throws_ok($$ select attach_exam_file(tests.id('run'), tests.id('eq'), tests.id('alpha') || '/' || tests.id('attempt') || '/scan', 'image/png') $$, 'P0001', 'invalid_input', 'a file of another attempt is refused');
select throws_ok($$ select attach_exam_file(tests.id('run'), tests.id('eq'), tests.id('alpha') || '/' || tests.id('run') || '/photo', 'text/html') $$, 'P0001', 'invalid_input', 'and another type');
select lives_ok($$ select attach_exam_file(tests.id('run'), tests.id('eq'), tests.id('alpha') || '/' || tests.id('run') || '/photo', 'image/jpeg') $$, 'the photo is attached');
select is(get_attempt_paper(tests.id('run')) -> 'questions' -> 0 ->> 'has_file', 'true', 'and shown as added');
select tests.login('student2');
select throws_ok($$ select attach_exam_file(tests.id('run'), tests.id('eq'), null, null) $$, 'P0001', 'not_found', 'another student cannot touch it');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('exam-answers', tests.id('alpha') || '/' || tests.id('run') || '/mine') $$, '42501', null, 'or upload to it');
select tests.login('student');
select submit_exam_attempt(tests.id('run'));
select is((select status from exam_attempts where id = tests.id('run')), 'submitted', 'a photo alone waits for a person instead of counting as empty');
select throws_ok($$ select attach_exam_file(tests.id('run'), tests.id('eq'), null, null) $$, 'P0001', 'window_closed', 'nothing changes after handing in');

-- Pen marks on an assignment
select tests.logout();
insert into assignments (institute_id, batch_id, course_id, subject_id, title, due_at, max_marks, published_at)
  select tests.id('alpha'), tests.id('batchA'), course_id, tests.id('maths'), 'Sheet', now() + interval '1 day', 10, now() from batches where id = tests.id('batchA');
insert into assignment_submissions (institute_id, assignment_id, enrollment_id, attempt_no, storage_path, file_name, is_late)
  select tests.id('alpha'), id, tests.id('e1'), 1, tests.id('alpha') || '/' || id || '/' || tests.id('e1') || '/f', 'work.pdf', false from assignments where institute_id = tests.id('alpha');
select tests.keep('work', (select id from assignment_submissions where institute_id = tests.id('alpha')));
select tests.login('teacher');
select lives_ok($$ select save_pen_marks(tests.id('work'), null, 2, '[{"tool":"cross","color":"red","points":[0.1,0.2]}]') $$, 'the teacher writes on handed in work');
select tests.login('student');
select is(get_marking(tests.id('work'), null), null, 'hidden until the marks are shown');
select tests.login('teacher');
select evaluate_submission(tests.id('work'), 7, null, true);
select tests.login('student');
select isnt(get_marking(tests.id('work'), null), null, 'then the student sees them');
select tests.login('parent');
select is(get_marking(tests.id('work'), null), null, 'a parent has no access to handed in work');
select tests.login('teacher2');
select throws_ok($$ select save_pen_marks(tests.id('work'), null, 2, '[]') $$, 'P0001', 'not_found', 'a teacher of another batch writes nothing');
select tests.login('outsider');
select is(get_marking(tests.id('work'), null), null, 'another institute sees nothing');
select * from finish();
rollback;
