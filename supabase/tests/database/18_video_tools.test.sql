begin;
\ir helpers.psql
select no_plan();
-- One lesson of batch A with a video, and one draft lesson
insert into learning_modules (id, institute_id, course_id, subject_id, title) values
  ('00000000-0000-4000-8000-0000000000a1', tests.id('alpha'), tests.id('course'), tests.id('maths'), 'Algebra');
insert into module_batches (institute_id, module_id, batch_id) values
  (tests.id('alpha'), '00000000-0000-4000-8000-0000000000a1', tests.id('batchA'));
insert into lessons (id, institute_id, module_id, title, status) values
  ('00000000-0000-4000-8000-0000000000b1', tests.id('alpha'), '00000000-0000-4000-8000-0000000000a1', 'Open', 'published'),
  ('00000000-0000-4000-8000-0000000000b2', tests.id('alpha'), '00000000-0000-4000-8000-0000000000a1', 'Draft', 'draft');
insert into learning_resources (id, institute_id, lesson_id, kind, title, url) values
  ('00000000-0000-4000-8000-0000000000c1', tests.id('alpha'), '00000000-0000-4000-8000-0000000000b1', 'video', 'V1', 'https://youtu.be/dQw4w9WgXcQ'),
  ('00000000-0000-4000-8000-0000000000c2', tests.id('alpha'), '00000000-0000-4000-8000-0000000000b2', 'video', 'V2', 'https://youtu.be/dQw4w9WgXcQ');

select tests.login('student');
select lives_ok($$ select save_video_position('00000000-0000-4000-8000-0000000000c1', 90, 600) $$, 'a student saves a position');
select lives_ok($$ select save_video_position('00000000-0000-4000-8000-0000000000c1', 120, 600) $$, 'and moves it');
select results_eq($$ select position_seconds, is_finished from video_positions $$, $$ values (120, false) $$, 'one row for each video');
select save_video_position('00000000-0000-4000-8000-0000000000c1', 580, 600);
select ok((select is_finished from video_positions), 'near the end counts as finished');
select throws_ok($$ select save_video_position('00000000-0000-4000-8000-0000000000c1', -1, 600) $$, 'P0001', 'invalid_input', 'no negative position');
select throws_ok($$ select save_video_position('00000000-0000-4000-8000-0000000000c2', 5, 600) $$, 'P0001', 'not_found', 'not in a draft lesson');
select lives_ok($$ insert into video_notes (institute_id, resource_id, at_seconds, body) values
  (tests.id('alpha'), '00000000-0000-4000-8000-0000000000c1', 30, 'Formula'), (tests.id('alpha'), '00000000-0000-4000-8000-0000000000c1', 40, null) $$, 'a note and a bookmark');
select throws_ok($$ insert into video_notes (institute_id, resource_id, at_seconds, body) values
  (tests.id('alpha'), '00000000-0000-4000-8000-0000000000c1', 30, '  ') $$, '23514', null, 'an empty note is refused');
select throws_ok($$ insert into video_notes (institute_id, resource_id, at_seconds) values
  (tests.id('alpha'), '00000000-0000-4000-8000-0000000000c2', 30) $$, '42501', null, 'nor a note in a draft lesson');
select throws_ok($$ insert into video_notes (institute_id, resource_id, at_seconds, user_id) values
  (tests.id('alpha'), '00000000-0000-4000-8000-0000000000c1', 30, tests.id('student2')) $$, '42501', null, 'or in the name of another');

select tests.login('student2');
select throws_ok($$ select save_video_position('00000000-0000-4000-8000-0000000000c1', 5, 600) $$, 'P0001', 'not_found', 'a student of another batch cannot');
select is_empty($$ select 1 from video_notes union all select 1 from video_positions $$, 'and reads nothing');
select tests.login('teacher');
select is_empty($$ select 1 from video_notes union all select 1 from video_positions $$, 'notes stay private from the teacher');
with gone as (delete from video_notes returning 1) select is((select count(*)::int from gone), 0, 'who cannot delete them');
select tests.login('admin');
select is_empty($$ select 1 from video_notes union all select 1 from video_positions $$, 'and from the administrator');
select tests.login('student');
with gone as (delete from video_notes returning 1) select is((select count(*)::int from gone), 2, 'the owner deletes them');
select tests.logout();
delete from learning_resources where id = '00000000-0000-4000-8000-0000000000c1';
select is((select count(*)::int from video_positions), 0, 'removing the video removes the positions');
set local role anon;
select throws_ok($$ select 1 from video_notes $$, '42501', null, 'a visitor reads nothing');
reset role;
select * from finish();
rollback;
