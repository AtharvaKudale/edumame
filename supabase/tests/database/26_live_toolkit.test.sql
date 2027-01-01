begin;
\ir helpers.psql
select no_plan();
-- A second student in batch A.
select tests.member('student3', 'alpha', 'student');
insert into students (institute_id, admission_no, full_name, date_of_birth, user_id)
  values (tests.id('alpha'), 'T3', 'Student Three', '2010-03-03', tests.id('student3'));
select tests.keep('s3', (select id from students where admission_no = 'T3'));
insert into enrollments (institute_id, student_id, batch_id, enrolled_on)
  values (tests.id('alpha'), tests.id('s3'), tests.id('batchA'), current_date - 100);
select tests.keep('e3', (select id from enrollments where student_id = tests.id('s3')));

select tests.login('teacher');
select tests.keep('live', schedule_live_class(tests.id('batchA'), tests.id('maths'), 'Algebra', now() - interval '5 minutes', now() + interval '55 minutes'));
select tests.login('student');
select throws_ok($$ select live_class_board(tests.id('live')) $$, 'P0001', 'not_found', 'nothing before the student entered');
select enter_live_class(tests.id('live'));
select is(live_class_pulse(tests.id('live'), true) -> 'poll', 'null'::jsonb, 'the board starts empty');
select tests.login('student3');
select enter_live_class(tests.id('live'));
select live_class_pulse(tests.id('live'), true);

-- Chat
select tests.login('student');
select lives_ok($$ select send_live_message(tests.id('live'), 'Hello') $$, 'a student writes');
select throws_ok($$ select send_live_message(tests.id('live'), '  ') $$, 'P0001', 'invalid_input', 'but not nothing');
select tests.login('teacher');
select send_live_message(tests.id('live'), 'Welcome');
select results_eq($$ select author_name, body, is_host from live_class_chat(tests.id('live')) $$,
  $$ values ('Student One', 'Hello', false), ('Teacher', 'Welcome', true) $$, 'the chat is kept with names from the database');
select is((select count(*)::int from live_class_messages), 2, 'the teacher reads the table');
select tests.login('student3');
select is((select count(*)::int from live_class_messages), 0, 'a student does not');
select is((select count(*)::int from live_class_chat(tests.id('live'))), 2, 'but reads the chat in the class');

-- Hands
select raise_live_hand(tests.id('live'), true);
select tests.login('student');
select raise_live_hand(tests.id('live'), true);
select raise_live_hand(tests.id('live'), true);
select is(jsonb_path_query_array(live_class_board(tests.id('live')), '$.hands[*].name'), '["Student Three", "Student One"]', 'hands are in order');
select throws_ok($$ select lower_live_hand(tests.id('live'), tests.id('e3')) $$, 'P0001', 'not_found', 'a student does not lower the hand of another');
select tests.login('teacher');
select lower_live_hand(tests.id('live'), tests.id('e3'));
select is(jsonb_path_query_array(live_class_board(tests.id('live')), '$.hands[*].name'), '["Student One"]', 'the teacher does');

-- Poll
select throws_ok($$ select open_live_poll(tests.id('live'), 'X', array['a'], null, null) $$, 'P0001', 'invalid_input', 'a poll needs two options');
select throws_ok($$ select open_live_poll(tests.id('live'), 'X', array['a', 'b'], 3, 30) $$, 'P0001', 'invalid_input', 'the right option exists');
select tests.keep('poll', open_live_poll(tests.id('live'), 'Clear so far?', array['Yes', 'No'], null, null));
select throws_ok($$ select vote_live_poll(tests.id('poll'), 1) $$, 'P0001', 'not_permitted', 'a teacher does not vote');
select tests.login('student');
select throws_ok($$ select open_live_poll(tests.id('live'), 'X', array['a', 'b'], null, null) $$, 'P0001', 'not_found', 'a student opens none');
select throws_ok($$ select vote_live_poll(tests.id('poll'), 3) $$, 'P0001', 'invalid_input', 'only an option that exists');
select is(live_class_board(tests.id('live')) -> 'poll' -> 'counts', 'null'::jsonb, 'no counts before the vote');
select vote_live_poll(tests.id('poll'), 2);
select vote_live_poll(tests.id('poll'), 1);
select is(live_class_board(tests.id('live')) -> 'poll' -> 'counts', '[1, 0]'::jsonb, 'a vote can change and shows the counts');

-- Quiz
select tests.login('teacher');
select tests.keep('quiz', open_live_poll(tests.id('live'), 'Two plus two?', array['3', '4'], 2, 60));
select is(live_class_board(tests.id('live')) -> 'poll' -> 'correct', '2'::jsonb, 'the teacher sees the right answer');
select tests.login('student');
select throws_ok($$ select vote_live_poll(tests.id('poll'), 1) $$, 'P0001', 'window_closed', 'the poll before it is closed');
select vote_live_poll(tests.id('quiz'), 2);
select throws_ok($$ select vote_live_poll(tests.id('quiz'), 1) $$, 'P0001', 'invalid_state', 'a quiz takes one answer');
select is((live_class_board(tests.id('live')) -> 'poll') - 'id' - 'seconds_left' - 'options' - 'question',
  '{"kind": "quiz", "is_open": true, "my_choice": 2, "correct": null, "my_points": null, "answers": 1, "counts": null}'::jsonb,
  'nothing gives the answer away while the quiz runs');
select is(live_class_board(tests.id('live')) -> 'leaders', '[]'::jsonb, 'not even the points');
select is((select count(*)::int from live_class_polls), 0, 'nor the table');
select tests.login('student3');
select vote_live_poll(tests.id('quiz'), 1);
select throws_ok($$ select close_live_poll(tests.id('quiz')) $$, 'P0001', 'not_found', 'a student does not end it');
select tests.logout();
update live_class_polls set opened_at = opened_at - interval '2 minutes';
select tests.login('student3');
select throws_ok($$ select vote_live_poll(tests.id('quiz'), 2) $$, 'P0001', 'window_closed', 'the time ends by itself');
select is(live_class_board(tests.id('live')) -> 'poll' -> 'correct', '2'::jsonb, 'then the answer shows');
select is(jsonb_path_query_array(live_class_board(tests.id('live')), '$.leaders[*].name'), '["Student One", "Student Three"]', 'and the leaderboard');
select ok((live_class_board(tests.id('live')) -> 'leaders' -> 0 ->> 'points')::int between 900 and 1000, 'a fast right answer earns most');
select is(live_class_board(tests.id('live')) -> 'leaders' -> 1 ->> 'points', '0', 'a wrong one nothing');

-- Questions
select tests.keep('ask1', ask_live_question(tests.id('live'), 'First?'));
select tests.keep('ask2', ask_live_question(tests.id('live'), 'Second?'));
select throws_ok($$ select vote_live_question(tests.id('ask2'), true) $$, 'P0001', 'not_permitted', 'nobody votes for the own question');
select tests.login('student');
select vote_live_question(tests.id('ask2'), true);
select vote_live_question(tests.id('ask2'), true);
select is(jsonb_path_query_array(live_class_board(tests.id('live')), '$.questions[*].body'), '["Second?", "First?"]', 'the most wanted comes first');
select is(live_class_board(tests.id('live')) -> 'questions' -> 0 -> 'votes', '1'::jsonb, 'one vote for each student');
select throws_ok($$ select settle_live_question(tests.id('ask2'), 'answered') $$, 'P0001', 'not_found', 'a student settles nothing');
select tests.login('teacher');
select settle_live_question(tests.id('ask2'), 'answered');
select is(jsonb_path_query_array(live_class_board(tests.id('live')), '$.questions[*].body'), '["First?", "Second?"]', 'an answered one goes down');
select settle_live_question(tests.id('ask1'), 'hide');
select is(jsonb_array_length(live_class_board(tests.id('live')) -> 'questions'), 1, 'and a hidden one is gone');

-- Others
select tests.login('student2');
select throws_ok($$ select live_class_board(tests.id('live')) $$, 'P0001', 'not_found', 'another batch gets no board');
select throws_ok($$ select vote_live_poll(tests.id('quiz'), 2) $$, 'P0001', 'not_found', 'no vote');
select throws_ok($$ select vote_live_question(tests.id('ask2'), true) $$, 'P0001', 'not_found', 'no vote for a question');
select throws_ok($$ select live_class_chat(tests.id('live')) $$, 'P0001', 'not_found', 'no chat');
select tests.login('parent');
select throws_ok($$ select live_class_chat(tests.id('live')) $$, 'P0001', 'not_found', 'nor does a parent');
select tests.login('teacher2');
select throws_ok($$ select open_live_poll(tests.id('live'), 'X', array['a', 'b'], null, null) $$, 'P0001', 'not_found', 'nor a colleague');
select is((select count(*)::int from live_class_log(tests.id('live'))) + (select count(*)::int from live_class_messages), 0, 'who sees no log');
select tests.login('outsider');
select is((select count(*)::int from live_class_log(tests.id('live'))) + (select count(*)::int from live_class_messages)
  + (select count(*)::int from live_class_polls) + (select count(*)::int from live_class_votes) + (select count(*)::int from live_class_questions)
  + (select count(*)::int from live_class_question_votes) + (select count(*)::int from live_class_stays), 0, 'nor another institute');
select tests.login('student');
select throws_ok($$ insert into live_class_votes (institute_id, poll_id, enrollment_id, choice, points)
  values (tests.id('alpha'), tests.id('quiz'), tests.id('e1'), 2, 1000) $$, '42501', null, 'nobody writes points by hand');

-- Time in the class
select tests.logout();
update live_class_stays set joined_at = now() - interval '3 minutes', last_seen_at = now() - interval '30 seconds', active_seconds = 100
  where enrollment_id = tests.id('e1');
select tests.login('student');
select live_class_pulse(tests.id('live'), false);
select live_class_pulse(tests.id('live'), true);
select tests.logout();
select results_eq($$ select active_seconds, last_seen_at = now() from live_class_stays where enrollment_id = tests.id('e1') $$,
  $$ values (100, true) $$, 'time behind another window is not active');
update live_class_stays set last_seen_at = now() - interval '20 seconds' where enrollment_id = tests.id('e1');
select tests.login('student');
select live_class_pulse(tests.id('live'), true);
select tests.logout();
select is((select active_seconds from live_class_stays where enrollment_id = tests.id('e1')), 120, 'time in front is');
update live_class_stays set last_seen_at = now() - interval '2 minutes' where enrollment_id = tests.id('e1');
select tests.login('student');
select live_class_pulse(tests.id('live'), true);
select tests.login('teacher');
select results_eq($$ select student_name, stays, minutes, active_minutes from live_class_log(tests.id('live')) $$,
  $$ values ('Student One', 2, 1.0, 2.0), ('Student Three', 1, 0.0, 0.0) $$, 'a long gap starts a new stay');

-- Attendance
select is((select count(*)::int from live_class_attendance(tests.id('batchA'), tests.id('maths'), current_date)), 0, 'nothing before the end');
select tests.logout();
delete from live_class_stays;
update live_classes set starts_at = now() - interval '61 minutes', ends_at = now() - interval '1 minute' where id = tests.id('live');
insert into live_class_stays (institute_id, live_class_id, enrollment_id, joined_at, last_seen_at) values
  (tests.id('alpha'), tests.id('live'), tests.id('e1'), now() - interval '65 minutes', now() - interval '21 minutes'),
  (tests.id('alpha'), tests.id('live'), tests.id('e3'), now() - interval '45 minutes', now() - interval '1 minute');
select tests.login('teacher');
create temp view suggestion as select * from live_class_attendance(tests.id('batchA'), tests.id('maths'),
  ((now() - interval '61 minutes') at time zone (select time_zone from institute_settings where institute_id = tests.id('alpha')))::date);
select set_eq($$ select enrollment_id, minutes, suggested from suggestion $$,
  $$ values (tests.id('e1'), 40::numeric, 'present'), (tests.id('e3'), 44::numeric, 'late') $$, 'half of the class counts, and late is late');
select tests.logout();
update live_class_stays set last_seen_at = now() - interval '50 minutes' where enrollment_id = tests.id('e1');
select tests.login('teacher');
select is((select suggested from suggestion where enrollment_id = tests.id('e1')), null, 'a short visit suggests nothing');
select tests.logout();
-- Starts with the first class, so that both are on one day when the test runs just after midnight.
insert into live_classes (institute_id, batch_id, subject_id, title, starts_at, ends_at)
  select institute_id, batch_id, subject_id, 'Second', starts_at, starts_at + interval '30 seconds' from live_classes where id = tests.id('live');
select tests.login('teacher');
select is((select suggested from suggestion where enrollment_id = tests.id('e3')), null, 'nor does one of two classes on a day');
select tests.login('student');
select throws_ok($$ select live_class_pulse(tests.id('live'), true) $$, 'P0001', 'window_closed', 'after the end nothing counts');
select tests.logout();
select * from finish();
rollback;
