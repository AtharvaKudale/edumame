begin;
\ir helpers.psql
select no_plan();

-- Two students of batch A write one exam on paper
insert into enrollments (institute_id, student_id, batch_id, enrolled_on) values (tests.id('alpha'), tests.id('s2'), tests.id('batchA'), current_date - 100);
select tests.keep('e3', (select id from enrollments where student_id = tests.id('s2') and batch_id = tests.id('batchA')));
select tests.login('teacher');
insert into question_banks (institute_id, subject_id, name) values (tests.id('alpha'), tests.id('maths'), 'Bank');
select tests.keep('bank', (select id from question_banks where name = 'Bank'));
select tests.keep('q1', save_question(tests.id('bank'), null, 'single', 'One', 'Algebra', 4, '[{"body":"a","is_correct":true},{"body":"b"}]', null, null));
select tests.keep('q2', save_question(tests.id('bank'), null, 'single', 'Two', 'algebra', 4, '[{"body":"a","is_correct":true},{"body":"b"}]', null, null));
select tests.keep('q3', save_question(tests.id('bank'), null, 'single', 'Three', null, 2, '[{"body":"a","is_correct":true},{"body":"b"}]', null, null));
insert into exams (institute_id, subject_id, title, opens_at, closes_at, duration_minutes, is_on_paper)
  values (tests.id('alpha'), tests.id('maths'), 'Unit', now() - interval '2 hours', now() + interval '1 hour', 60, true);
select tests.keep('exam', (select id from exams where title = 'Unit'));
insert into exam_batches (institute_id, exam_id, batch_id) values (tests.id('alpha'), tests.id('exam'), tests.id('batchA'));
insert into exam_questions (institute_id, exam_id, question_id, marks, negative_marks)
  select tests.id('alpha'), tests.id('exam'), id, default_marks, 0 from questions where bank_id = tests.id('bank');
select publish_exam(tests.id('exam'));
create function pg_temp.sheet(p_one int, p_two int, p_three int) returns jsonb language sql stable as $$
  select jsonb_object_agg(eq.id, jsonb_build_array(case q.prompt when 'One' then p_one when 'Two' then p_two else p_three end))
  from public.exam_questions eq join public.questions q on q.id = eq.question_id where eq.exam_id = tests.id('exam') $$;
select save_answer_sheet(tests.id('exam'), tests.id('e1'), pg_temp.sheet(1, 1, 1));
select save_answer_sheet(tests.id('exam'), tests.id('e3'), pg_temp.sheet(2, 2, 1));
select tests.logout();
update exams set closes_at = now() - interval '1 second' where id = tests.id('exam');
select tests.login('teacher');
select is(publish_results(tests.id('exam')), 2, 'the results come out');
select results_eq($$ select rank, students, percentile from exam_results order by rank $$,
  $$ values (1, 2, 100.00), (2, 2, 50.00) $$, 'with rank and percentile');
select is((select full_marks from exam_question_analysis(tests.id('exam')) where prompt = 'One'), 1::bigint, 'the analysis counts full marks');
select is((select percentage from exam_question_analysis(tests.id('exam')) where prompt = 'Three'), 100.0, 'and the score of a question');

-- Topics
select tests.login('student2');
select results_eq($$ select topic, questions, percentage from student_topics(tests.id('s2')) $$,
  $$ values ('Algebra', 2::bigint, 0.0), ('Other', 1::bigint, 100.0) $$, 'the weak topic comes first');
select is_empty($$ select * from student_topics(tests.id('s1')) $$, 'topics of others are closed');
select is_empty($$ select * from exam_question_analysis(tests.id('exam')) $$, 'and the analysis');
select is((select count(*)::int from exam_results), 1, 'a student reads only the own rank');
select tests.login('parent');
select isnt_empty($$ select * from student_topics(tests.id('s1')) $$, 'a parent sees the topics of the child');
select tests.login('teacher2');
select is_empty($$ select * from student_topics(tests.id('s1')) $$, 'a teacher of another batch does not');
select tests.login('outsider');
select is_empty($$ select * from student_topics(tests.id('s1')) $$, 'nor another institute');

-- Badges
select tests.login('student');
select results_eq($$ select kind, detail from student_badges $$, $$ values ('full_marks', 'Full marks in Unit') $$, 'full marks earn a badge');
select is((select count(*)::int from notifications where title = 'New badge'), 1, 'with a notice');
select throws_ok($$ insert into student_badges (institute_id, student_id, kind, period, detail) values (tests.id('alpha'), tests.id('s1'), 'top_three', 'x', 'x') $$, '42501', null, 'nobody gives a badge to himself');
select tests.login('student2');
select is_empty($$ select 1 from student_badges $$, 'badges of others stay with them');
select tests.logout();
insert into attendance_sessions (institute_id, batch_id, subject_id, held_on, status, submitted_at)
  select tests.id('alpha'), tests.id('batchA'), tests.id('maths'), date_trunc('month', current_date - interval '1 month')::date + n, 'submitted', now() from generate_series(0, 11) n;
insert into attendance_records (institute_id, session_id, enrollment_id, status)
  select tests.id('alpha'), s.id, e.id, case when e.id = tests.id('e3') and extract(day from s.held_on) = 1 then 'absent' else 'present' end
  from attendance_sessions s, enrollments e where s.institute_id = tests.id('alpha') and e.batch_id = tests.id('batchA');
select lives_ok($$ select app.award_month_badges() $$, 'the monthly badges are given');
select is((select count(*)::int from student_badges where kind = 'attendance' and institute_id = tests.id('alpha')), 1, 'to the student with full attendance only');
select app.award_month_badges();
select is((select count(*)::int from student_badges where kind = 'attendance' and institute_id = tests.id('alpha')), 1, 'and once');

-- Leaderboard
select tests.login('teacher');
select is((select count(*)::int from leaderboard(tests.id('batchA'), current_date)), 2, 'the teacher sees the whole batch');
select throws_ok($$ select * from leaderboard(tests.id('batchB'), current_date) $$, 'P0001', 'not_found', 'but not another one');
select is((select points from leaderboard(tests.id('batchA'), current_date) where place = 1), 100.0, 'parts without records do not count');
select tests.login('student2');
select is((select place from leaderboard(tests.id('batchA'), current_date) where is_own), 2::bigint, 'a student sees the own place');
select results_eq($$ select is_own, exams is not null from leaderboard(tests.id('batchA'), current_date) order by place $$,
  $$ values (false, false), (true, true) $$, 'and of others only the points');
select tests.login('admin');
update institute_settings set show_leaderboard = false where institute_id = tests.id('alpha');
select tests.login('student2');
select is_empty($$ select * from leaderboard(tests.id('batchA'), current_date) $$, 'the institute can switch it off for families');
select tests.login('student');
select throws_ok($$ select * from leaderboard(tests.id('batchB'), current_date) $$, 'P0001', 'not_found', 'a student sees no other batch');
select tests.login('outsider');
select throws_ok($$ select * from leaderboard(tests.id('batchA'), current_date) $$, 'P0001', 'not_found', 'nor does another institute');

-- Reopening takes the badge and the rank back
select tests.login('teacher');
select reopen_results(tests.id('exam'), 'Wrong key');
select tests.logout();
select is((select count(*)::int from student_badges where kind = 'full_marks' and institute_id = tests.id('alpha')), 0, 'a reopened exam takes its badges back');

-- Study plan
select tests.login('student');
select lives_ok($$ insert into study_tasks (institute_id, student_id, title, planned_on) values (tests.id('alpha'), tests.id('s1'), 'Read', current_date) $$, 'a student plans');
select throws_ok($$ insert into study_tasks (institute_id, student_id, title, planned_on) values (tests.id('alpha'), tests.id('s2'), 'Read', current_date) $$, '42501', null, 'only for the own account');
select tests.login('parent');
select is((select count(*)::int from study_tasks), 1, 'a parent reads the plan');
update study_tasks set done_at = now();
select is((select count(*)::int from study_tasks where done_at is not null), 0, 'without changing it');
select tests.login('student2');
select is_empty($$ select 1 from study_tasks $$, 'a classmate does not read it');
select tests.login('teacher');
select is_empty($$ select 1 from study_tasks $$, 'nor a teacher');

-- Current affairs
select lives_ok($$ insert into current_affairs (institute_id, title, body, category, happened_on) values (tests.id('alpha'), 'News', 'Text', 'sports', current_date) $$, 'a teacher writes news');
select throws_ok($$ insert into current_affairs (institute_id, title, body, category, happened_on, source_url) values (tests.id('alpha'), 'News', 'Text', 'sports', current_date, 'javascript:alert(1)') $$, '23514', null, 'a link must be https');
select tests.login('parent');
select is((select count(*)::int from current_affairs), 1, 'the family reads them');
select throws_ok($$ insert into current_affairs (institute_id, title, body, category, happened_on) values (tests.id('alpha'), 'x', 'x', 'sports', current_date) $$, '42501', null, 'but writes none');
delete from current_affairs;
select is((select count(*)::int from current_affairs), 1, 'and removes none');
select tests.login('outsider');
select is_empty($$ select 1 from current_affairs where title = 'News' $$, 'another institute reads nothing');
select * from finish();
rollback;
