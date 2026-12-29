begin;
\ir helpers.psql
select no_plan();
create function pg_temp.opts() returns jsonb language sql immutable as
  $$ select '[{"body":"3"},{"body":"4","is_correct":true},{"body":"5"},{"body":"6"}]'::jsonb $$;
create function pg_temp.q(p_text text, p_level text default 'easy') returns jsonb language sql immutable as
  $$ select jsonb_build_object('kind', 'single', 'prompt', p_text, 'topic', 'Sums', 'marks', 2, 'difficulty', p_level, 'options', pg_temp.opts()) $$;
grant execute on function pg_temp.opts(), pg_temp.q(text, text) to authenticated;

select tests.login('teacher');
insert into question_banks (institute_id, subject_id, name) values (tests.id('alpha'), tests.id('maths'), 'Bank');
select tests.keep('bank', (select id from question_banks where name = 'Bank'));

-- Import
select is(import_questions(tests.id('bank'), jsonb_build_array(pg_temp.q('Q1'), pg_temp.q('Q2'), pg_temp.q('Q3', 'hard'))), 3, 'a list of questions is imported');
select is((select count(*)::int from questions where difficulty = 'hard'), 1, 'with their difficulty');
select throws_ok($$ select import_questions(tests.id('bank'), jsonb_build_array(pg_temp.q('Good'), pg_temp.q('Bad') || '{"options": []}')) $$,
  'P0001', 'invalid_input', 'one bad question stops the import');
select is((select count(*)::int from questions where prompt = 'Good'), 0, 'and nothing of it stays');
select throws_ok($$ select import_questions(tests.id('bank'), jsonb_build_array(pg_temp.q('X', 'extreme'))) $$, 'P0001', 'invalid_input', 'an unknown difficulty is refused');
select throws_ok($$ select import_questions(tests.id('bank'), '[]') $$, 'P0001', 'invalid_input', 'an empty list too');
select throws_ok($$ select import_questions(tests.id('bank'), jsonb_build_array(pg_temp.q('X') || '{"marks": 0}')) $$, 'P0001', 'invalid_input', 'and a question without marks');
select tests.login('student');
select throws_ok($$ select import_questions(tests.id('bank'), jsonb_build_array(pg_temp.q('X'))) $$, 'P0001', 'not_found', 'a student imports nothing');

-- Pictures
select tests.login('teacher');
select throws_ok($$ select save_question(tests.id('bank'), null, 'single', 'P', null, 1, pg_temp.opts(), null, null, 'easy', tests.id('alpha') || '/' || tests.id('bank') || '/none') $$,
  'P0001', 'invalid_input', 'a picture must be uploaded first');
select lives_ok($$ insert into storage.objects (bucket_id, name) values ('questions', tests.id('alpha') || '/' || tests.id('bank') || '/pic') $$, 'the teacher uploads one');
select tests.keep('pic', save_question(tests.id('bank'), null, 'single', 'Picture', null, 2, pg_temp.opts(), null, null, 'medium', tests.id('alpha') || '/' || tests.id('bank') || '/pic'));
select isnt(question_image(tests.id('pic')), null, 'and sees it');
select save_question(tests.id('bank'), tests.id('pic'), 'single', 'Picture 2', null, 2, pg_temp.opts(), null, null);
select isnt((select image_path from questions where id = tests.id('pic')), null, 'editing the text keeps the picture');
select tests.login('student');
select is(question_image(tests.id('pic')), null, 'a student does not see it before the exam');
select is_empty($$ select 1 from storage.objects where bucket_id = 'questions' $$, 'nor the file');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('questions', tests.id('alpha') || '/' || tests.id('bank') || '/mine') $$, '42501', null, 'and uploads none');

-- An exam with two timed sections
select tests.login('teacher');
insert into exams (institute_id, subject_id, title, opens_at, closes_at, duration_minutes, shuffle_questions, shuffle_options)
  values (tests.id('alpha'), tests.id('maths'), 'Mock', now() - interval '1 hour', now() + interval '1 day', 60, true, true);
select tests.keep('exam', (select id from exams where title = 'Mock'));
insert into exam_batches (institute_id, exam_id, batch_id) values (tests.id('alpha'), tests.id('exam'), tests.id('batchA'));
insert into exam_sections (institute_id, exam_id, title, position, minutes) values
  (tests.id('alpha'), tests.id('exam'), 'One', 1, 20), (tests.id('alpha'), tests.id('exam'), 'Two', 2, 30);
select tests.keep('one', (select id from exam_sections where title = 'One')), tests.keep('two', (select id from exam_sections where title = 'Two'));
select throws_ok($$ select pick_questions(tests.id('exam'), 3, 0, null, null, 'easy') $$, 'P0001', 'invalid_input', 'only two easy questions exist');
select is(pick_questions(tests.id('exam'), 2, 0.5, null, 'sums', 'easy', 'single', tests.id('one')), 2, 'two easy ones are picked');
select is((select count(*)::int from exam_questions where section_id = tests.id('one') and negative_marks = 0.5 and marks = 2), 2, 'into the section with marks');
select throws_ok($$ select pick_questions(tests.id('exam'), 1, 0, null, null, 'easy') $$, 'P0001', 'invalid_input', 'none is picked twice');
insert into exam_questions (institute_id, exam_id, question_id, marks, negative_marks) values (tests.id('alpha'), tests.id('exam'), tests.id('pic'), 2, 0);
select throws_ok($$ select publish_exam(tests.id('exam')) $$, 'P0001', 'invalid_state', 'every question needs a section');
update exam_questions set section_id = tests.id('two') where question_id = tests.id('pic');
select throws_ok($$ select publish_exam(tests.id('exam')) $$, 'P0001', 'invalid_state', 'the minutes must add up');
update exam_sections set minutes = 40 where id = tests.id('two');
select lives_ok($$ select publish_exam(tests.id('exam')) $$, 'then it is published');
select throws_ok($$ insert into exam_sections (institute_id, exam_id, title, position) values (tests.id('alpha'), tests.id('exam'), 'Late', 3) $$, 'P0001', 'invalid_state', 'no section is added later');

select tests.login('student');
select is_empty($$ select 1 from exam_sections $$, 'a student does not read the sections table');
select throws_ok($$ select pick_questions(tests.id('exam'), 1, 0) $$, 'P0001', 'not_found', 'or pick questions');
select tests.keep('attempt', start_exam_attempt(tests.id('exam')));
select is(get_attempt_paper(tests.id('attempt')) -> 'section' ->> 'title', 'One', 'the first section is open');
select is(jsonb_array_length(get_attempt_paper(tests.id('attempt')) -> 'questions'), 2, 'with its own questions only');
select is(get_attempt_paper(tests.id('attempt')), get_attempt_paper(tests.id('attempt')), 'the shuffled order stays the same');
select ok(get_attempt_paper(tests.id('attempt'))::text not like '%correct%', 'and no key is in it');
select is(question_image(tests.id('pic')), null, 'the picture of section two is still closed');
select tests.logout();
select tests.keep('eq1', (select id from exam_questions where section_id = tests.id('one') limit 1)), tests.keep('eq2', (select id from exam_questions where section_id = tests.id('two')));
select tests.login('student');
select lives_ok($$ select save_exam_answer(tests.id('attempt'), tests.id('eq1'), '{}', null) $$, 'an answer in the open section is saved');
select throws_ok($$ select save_exam_answer(tests.id('attempt'), tests.id('eq2'), '{}', null) $$, 'P0001', 'window_closed', 'one in a later section is not');
select tests.logout();
update exam_attempts set started_at = now() - interval '25 minutes', expires_at = now() + interval '35 minutes';
select tests.login('student');
select is(get_attempt_paper(tests.id('attempt')) -> 'section' ->> 'title', 'Two', 'after 20 minutes section two opens');
select isnt(question_image(tests.id('pic')), null, 'with its picture');
select isnt_empty($$ select 1 from storage.objects where bucket_id = 'questions' $$, 'which the student can load');
select throws_ok($$ select save_exam_answer(tests.id('attempt'), tests.id('eq1'), '{}', null) $$, 'P0001', 'window_closed', 'section one is closed');
select lives_ok($$ select save_exam_answer(tests.id('attempt'), tests.id('eq2'), '{}', null) $$, 'section two takes answers');
select tests.login('student2');
select is(question_image(tests.id('pic')), null, 'a student without the exam sees no picture');
select tests.login('outsider');
select is(question_image(tests.id('pic')), null, 'nor another institute');
select is_empty($$ select 1 from exam_sections $$, 'which reads no sections');

select tests.login('student');
select submit_exam_attempt(tests.id('attempt'));
select is(question_image(tests.id('pic')), null, 'after handing in, the picture closes until the results');
select tests.logout();
update exams set closes_at = now() - interval '1 second' where id = tests.id('exam');
select tests.login('teacher');
select publish_results(tests.id('exam'));
select tests.login('student');
select is(jsonb_array_length(get_attempt_review(tests.id('attempt'))), 3, 'the marked paper has every section');
select isnt(question_image(tests.id('pic')), null, 'and the picture');
select tests.logout();
set local role anon;
select throws_ok($$ select question_image(gen_random_uuid()) $$, '42501', null, 'a visitor calls nothing');
reset role;
select * from finish();
rollback;
