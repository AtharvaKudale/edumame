begin;
\ir helpers.psql
select no_plan();
-- A second student in batch A
select tests.member('mate', 'alpha', 'student');
with s as (insert into students (institute_id, admission_no, full_name, date_of_birth, user_id) values (tests.id('alpha'), 'T9', 'Mate', '2010-01-01', tests.id('mate')) returning id)
  insert into enrollments (institute_id, student_id, batch_id, enrolled_on) select tests.id('alpha'), id, tests.id('batchA'), current_date from s;

select tests.login('student');
select throws_ok($$ select start_topic(tests.id('batchB'), tests.id('maths'), 'doubt', 'T', 'B') $$, 'P0001', 'not_permitted', 'no doubt in another batch');
select throws_ok($$ select start_topic(tests.id('batchA'), tests.id('maths'), 'doubt', ' ', 'B') $$, 'P0001', 'invalid_input', 'a doubt needs a title');
select throws_ok($$ select start_topic(tests.id('batchA'), tests.id('maths'), 'doubt', 'T', 'B', tests.id('alpha') || '/' || tests.id('student') || '/none') $$, 'P0001', 'invalid_input', 'a file must exist');
select lives_ok($$ insert into storage.objects (bucket_id, name) values ('discussions', tests.id('alpha') || '/' || tests.id('student') || '/pic') $$, 'the student uploads a picture');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('discussions', tests.id('alpha') || '/' || tests.id('mate') || '/pic') $$, '42501', null, 'not in the folder of another');
select tests.keep('doubt', start_topic(tests.id('batchA'), tests.id('maths'), 'doubt', 'Quadratics', 'Why two roots?', tests.id('alpha') || '/' || tests.id('student') || '/pic'));
select tests.keep('talk', start_topic(tests.id('batchA'), tests.id('maths'), 'discussion', 'Study group', 'Anyone?'));
select is((select count(*)::int from discussion_topics), 2, 'the author sees both');
select throws_ok($$ update discussion_topics set title = 'x' $$, '42501', null, 'and edits nothing directly');
select throws_ok($$ select hide_post(tests.id('talk'), null, true) $$, 'P0001', 'not_found', 'and hides nothing');

select tests.login('mate');
select results_eq($$ select title from discussion_topics $$, $$ values ('Study group') $$, 'a classmate sees the discussion, not the doubt');
select is_empty($$ select 1 from storage.objects where bucket_id = 'discussions' $$, 'nor the picture in it');
select throws_ok($$ select reply_to_topic(tests.id('doubt'), 'Me too') $$, 'P0001', 'not_found', 'and cannot answer the doubt');
select throws_ok($$ select set_topic_solved(tests.id('talk'), true) $$, 'P0001', 'not_found', 'or close a topic of another');
select lives_ok($$ select reply_to_topic(tests.id('talk'), 'Yes, me') $$, 'but replies in the discussion');

select tests.login('teacher');
select is((select count(*)::int from discussion_topics), 2, 'the teacher sees both');
select isnt_empty($$ select 1 from storage.objects where bucket_id = 'discussions' $$, 'and the picture');
select is((select count(*)::int from notifications where kind = 'discussion'), 1, 'and was told about the doubt');
select throws_ok($$ select start_topic(tests.id('batchA'), tests.id('maths'), 'doubt', 'T', 'B') $$, 'P0001', 'invalid_input', 'a teacher asks no doubt');
select lives_ok($$ select reply_to_topic(tests.id('doubt'), 'Because of the square') $$, 'the teacher answers');
select lives_ok($$ select set_topic_solved(tests.id('doubt'), true) $$, 'and marks it as solved');
select lives_ok($$ select hide_post(tests.id('talk'), (select id from discussion_replies where topic_id = tests.id('talk')), true) $$, 'and hides a reply');
select is((select count(*)::int from discussion_replies where topic_id = tests.id('talk')), 1, 'which stays visible to the teacher');
select tests.login('teacher2');
select is_empty($$ select 1 from discussion_topics $$, 'a teacher of another batch sees nothing');
select throws_ok($$ select hide_post(tests.id('talk'), null, true) $$, 'P0001', 'not_found', 'and hides nothing');

select tests.login('student');
select is((select count(*)::int from discussion_replies), 1, 'the hidden reply is gone for the student');
select is((select count(*)::int from notifications where title like 'Reply:%'), 2, 'who was told about each reply');
select is((select status from discussion_topics where id = tests.id('doubt')), 'solved', 'the doubt is solved');
select reply_to_topic(tests.id('doubt'), 'Still unclear');
select is((select status from discussion_topics where id = tests.id('doubt')), 'open', 'and opens again with a new question');
select tests.login('admin');
select hide_post(tests.id('talk'), null, true);
select tests.login('mate');
select is_empty($$ select 1 from discussion_topics union all select 1 from discussion_replies $$, 'a hidden topic disappears with its replies');
select throws_ok($$ select reply_to_topic(tests.id('talk'), 'x') $$, 'P0001', 'not_found', 'and takes no reply');
select tests.login('parent');
select is_empty($$ select 1 from discussion_topics $$, 'parents do not read discussions');
select tests.login('outsider');
select is_empty($$ select 1 from discussion_topics $$, 'nor another institute');

-- Mentors
select tests.login('teacher');
select throws_ok($$ select set_mentor(tests.id('s2'), (select id from staff_profiles where user_id = tests.id('teacher'))) $$, 'P0001', 'not_found', 'a teacher does not choose mentors');
select tests.login('admin');
select throws_ok($$ select set_mentor(tests.id('s2'), (select id from staff_profiles where user_id = tests.id('accountant'))) $$, 'P0001', 'invalid_input', 'a mentor is a teacher');
select lives_ok($$ select set_mentor(tests.id('s2'), (select id from staff_profiles where user_id = tests.id('teacher'))) $$, 'an administrator chooses one');
select tests.login('teacher');
select isnt_empty($$ select 1 from students where id = tests.id('s2') $$, 'who then sees the student of another batch');
select throws_ok($$ select add_mentor_note(tests.id('s1'), current_date, 'x', true) $$, 'P0001', 'not_found', 'but writes about no other student');
select throws_ok($$ select add_mentor_note(tests.id('s2'), current_date + 3, 'x', true) $$, 'P0001', 'invalid_input', 'or about the future');
select lives_ok($$ select add_mentor_note(tests.id('s2'), current_date, 'Private worry', false), add_mentor_note(tests.id('s2'), current_date, 'Good week', true) $$, 'two notes');
select is((select count(*)::int from mentor_notes), 2, 'the mentor reads both');
select tests.login('student2');
select results_eq($$ select body from mentor_notes $$, $$ values ('Good week') $$, 'the student reads the shared one');
select isnt_empty($$ select 1 from student_mentors $$, 'and sees the mentor');
select tests.login('student');
select is_empty($$ select 1 from mentor_notes union all select 1 from student_mentors $$, 'another student sees nothing');
select tests.login('teacher2');
select is_empty($$ select 1 from mentor_notes $$, 'nor a teacher who is not the mentor');
select tests.login('admin');
select set_mentor(tests.id('s2'), null);
select tests.login('teacher');
select is_empty($$ select 1 from mentor_notes $$, 'a former mentor no longer reads the notes');
select is_empty($$ select 1 from students where id = tests.id('s2') $$, 'or the student');
select tests.logout();
set local role anon;
select throws_ok($$ select 1 from discussion_topics $$, '42501', null, 'a visitor reads nothing');
select throws_ok($$ select set_mentor(gen_random_uuid(), null) $$, '42501', null, 'and calls nothing');
reset role;
select * from finish();
rollback;
