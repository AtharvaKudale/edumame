begin;
\ir helpers.psql
select no_plan();
insert into learning_modules (institute_id, course_id, subject_id, title)
  select tests.id('alpha'), b.course_id, tests.id('maths'), 'Algebra' from batches b where b.id = tests.id('batchA');
select tests.keep('mod', (select id from learning_modules));
insert into lessons (institute_id, module_id, title, status, position) values (tests.id('alpha'), tests.id('mod'), 'Sets', 'published', 4);
select tests.keep('les', (select id from lessons));

select tests.login('teacher');
select tests.keep('live', schedule_live_class(tests.id('batchA'), tests.id('maths'), 'Vectors', now() - interval '5 minutes', now() + interval '55 minutes'));
select send_live_message(tests.id('live'), 'Welcome');
select throws_ok($$ select set_recording_module(tests.id('live'), tests.id('mod')) $$, 'P0001', 'invalid_input', 'a module that the batch does not have');
select tests.logout();
insert into module_batches (institute_id, module_id, batch_id) values (tests.id('alpha'), tests.id('mod'), tests.id('batchA'));

-- Who may add a video
select tests.login('student');
select is(can_host_video(tests.id('les'), null) or can_host_video(null, tests.id('live')), false, 'not a student');
select throws_ok($$ select start_hosted_video(gen_random_uuid(), 'X', tests.id('les'), null) $$, 'P0001', 'not_found', 'who starts none either');
select tests.login('teacher2');
select is(can_host_video(null, tests.id('live')), false, 'not the teacher of another batch');
select tests.login('outsider');
select is(can_host_video(tests.id('les'), null) or can_host_video(null, tests.id('live')), false, 'not another institute');
select tests.login('teacher');
select is(can_host_video(tests.id('les'), null) and can_host_video(null, tests.id('live')), true, 'the teacher does');
select is(can_host_video(tests.id('les'), tests.id('live')) or can_host_video(null, null), false, 'for one thing at a time');

-- A lesson video
select tests.keep('v1', start_hosted_video('11111111-1111-4111-8111-111111111111', 'Sets explained', tests.id('les'), null));
select throws_ok($$ select start_hosted_video('11111111-1111-4111-8111-111111111111', 'X', tests.id('les'), null) $$, 'P0001', 'duplicate', 'each file belongs to one video');
select tests.login('student');
select is_empty($$ select 1 from hosted_videos $$, 'nothing shows before the upload is complete');
select throws_ok($$ select finish_hosted_video(tests.id('v1'), 600, 0, null, null) $$, 'P0001', 'not_found', 'and a student completes nothing');
select tests.login('teacher');
select throws_ok($$ select finish_hosted_video(tests.id('v1'), 600, 0, 700, null) $$, 'P0001', 'invalid_input', 'the end lies inside');
select finish_hosted_video(tests.id('v1'), 600, 0, null, null);
select throws_ok($$ select finish_hosted_video(tests.id('v1'), 600, 0, null, null) $$, 'P0001', 'invalid_state', 'once');
select results_eq($$ select title, hosted_video_id from learning_resources $$, $$ values ('Sets explained', tests.id('v1')) $$, 'it is in the lesson');
select tests.login('student');
select is((select title from hosted_videos), 'Sets explained', 'a student of the batch may watch');
select throws_ok($$ select trim_hosted_video(tests.id('v1'), 5, 500) $$, 'P0001', 'not_found', 'but not change it');
select throws_ok($$ select remove_hosted_video(tests.id('v1')) $$, 'P0001', 'not_found', 'or delete it');
select throws_ok($$ insert into hosted_videos (institute_id, host_id, title, lesson_id) values (tests.id('alpha'), gen_random_uuid(), 'X', tests.id('les')) $$, '42501', null, 'or write the table');
select tests.login('student2');
select is_empty($$ select 1 from hosted_videos $$, 'another batch does not see it');
select tests.login('outsider');
select is_empty($$ select 1 from hosted_videos $$, 'nor does another institute');
select tests.login('teacher');
select trim_hosted_video(tests.id('v1'), 5, 500);
select results_eq($$ select trim_start, trim_end from hosted_videos where id = tests.id('v1') $$, $$ values (5, 500) $$, 'the teacher trims');
select throws_ok($$ select trim_hosted_video(tests.id('v1'), 500, 5) $$, 'P0001', 'invalid_input', 'in the right order');
select throws_ok($$ insert into learning_resources (institute_id, lesson_id, kind, title, hosted_video_id)
  values (tests.id('alpha'), tests.id('les'), 'video', 'X', tests.id('v1')) $$, '42501', null, 'only the functions link a video');

-- A recording
select tests.login('student');
select is_empty($$ select 1 from live_class_messages $$, 'the chat stays in the class');
select tests.login('teacher');
select set_recording_module(tests.id('live'), tests.id('mod'));
select tests.keep('v2', start_hosted_video('22222222-2222-4222-8222-222222222222', 'Vectors', null, tests.id('live')));
select finish_hosted_video(tests.id('v2'), 3000, 12, 2900, now());
select results_eq($$ select title, status, position from lessons where title = 'Vectors' $$, $$ values ('Vectors', 'published', 5) $$, 'the recording is a new lesson at the end');
select set_recording_module(tests.id('live'), tests.id('mod'));
select is((select count(*)::int from lessons where title = 'Vectors'), 1, 'once');
select tests.login('student');
select is((select count(*)::int from hosted_videos where live_class_id = tests.id('live')), 1, 'a student watches the recording');
select is((select body from live_class_messages), 'Welcome', 'and reads the chat beside it');
select throws_ok($$ select set_recording_module(tests.id('live'), null) $$, 'P0001', 'not_found', 'but does not move it');
select tests.login('parent');
select is((select count(*)::int from hosted_videos where live_class_id = tests.id('live')), 1, 'a parent watches too');
select tests.login('student2');
select is((select count(*)::int from hosted_videos) + (select count(*)::int from live_class_messages), 0, 'another batch gets neither');

select tests.login('teacher');
select is(remove_hosted_video(tests.id('v2')), '22222222-2222-4222-8222-222222222222'::uuid, 'deleting gives the id at the host');
select is((select count(*)::int from learning_resources where title = 'Vectors'), 0, 'and takes it out of the lesson');
select is((select status from lessons where title = 'Vectors'), 'draft', 'and students no longer see the empty lesson');
select tests.logout();
select * from finish();
rollback;
