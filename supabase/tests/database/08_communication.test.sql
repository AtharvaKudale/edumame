begin;
\ir helpers.psql
select no_plan();

-- Announcements
select tests.login('teacher');
select throws_ok($$ select publish_announcement(tests.id('alpha'), 'T', 'B', '{student}', '{}', null) $$, 'P0001', 'not_permitted', 'a teacher cannot address the whole institute');
select throws_ok($$ select publish_announcement(tests.id('alpha'), 'T', 'B', '{student}', array[tests.id('batchB')], null) $$, 'P0001', 'not_permitted', 'nor a batch of others');
select throws_ok($$ select publish_announcement(tests.id('alpha'), 'T', 'B', '{}', array[tests.id('batchA')], null) $$, 'P0001', 'not_permitted', 'nor the staff');
select tests.keep('ann', publish_announcement(tests.id('alpha'), 'Trip', 'Bring lunch', '{student,parent}', array[tests.id('batchA')], null));
select throws_ok($$ insert into announcements (institute_id, title, body) values (tests.id('alpha'), 'x', 'y') $$, '42501', null, 'no direct writes');
select tests.login('student');
select is((select title from announcements), 'Trip', 'a student of the batch reads it');
select is((select count(*)::int from notifications where kind = 'announcement'), 1, 'and is notified');
select throws_ok($$ select publish_announcement(tests.id('alpha'), 'T', 'B', '{}', '{}', null) $$, 'P0001', 'not_permitted', 'a student cannot publish');
select throws_ok($$ select withdraw_announcement(tests.id('ann')) $$, 'P0001', 'not_found', 'nor withdraw');
select tests.login('parent');
select is((select count(*)::int from announcements), 1, 'a parent reads it');
select tests.login('student2');
select is((select count(*)::int from announcements) + (select count(*)::int from notifications), 0, 'another batch does not');
select tests.login('teacher2');
select is((select count(*)::int from announcements), 0, 'nor does a role that was not addressed');
select tests.login('admin');
select tests.keep('ann2', publish_announcement(tests.id('alpha'), 'Holiday', 'Closed', '{}', '{}', null));
select throws_ok($$ select publish_announcement(tests.id('alpha'), ' ', 'B', '{}', '{}', null) $$, 'P0001', 'invalid_input', 'a title is needed');
select throws_ok($$ select publish_announcement(tests.id('beta'), 'T', 'B', '{}', '{}', null) $$, 'P0001', 'not_permitted', 'not in another institute');
select tests.login('student2');
select is((select title from announcements), 'Holiday', 'everyone reads an announcement for the institute');
select tests.login('outsider');
select is((select count(*)::int from announcements), 0, 'except another institute');
select tests.login('teacher');
select throws_ok($$ select withdraw_announcement(tests.id('ann2')) $$, 'P0001', 'not_found', 'a teacher withdraws only own ones');
select lives_ok($$ select withdraw_announcement(tests.id('ann')) $$, 'the author withdraws it');
select tests.login('student');
select is((select count(*)::int from announcements where title = 'Trip') + (select count(*)::int from notifications where title = 'Trip'), 0, 'it disappears with its notification');

-- Notifications belong to one person
update notifications set read_at = now();
select is((select count(*)::int from notifications where read_at is null), 0, 'a person marks own notifications as read');
select throws_ok($$ update notifications set title = 'x' $$, '42501', null, 'but cannot change them');
select throws_ok($$ insert into notifications (institute_id, user_id, kind, title, dedupe_key)
  values (tests.id('alpha'), tests.id('parent'), 'fee', 'Pay here', 'x') $$, '42501', null, 'nor send one');
select tests.logout();
select is((select count(*)::int from notifications where user_id <> tests.id('student') and read_at is not null), 0, 'others stay unread');

-- Events and preferences
select tests.login('student');
insert into notification_preferences (kind, is_enabled) values ('assignment', false);
select throws_ok($$ insert into notification_preferences (user_id, kind, is_enabled) values (tests.id('parent'), 'fee', false) $$,
  '42501', null, 'preferences of others are closed');
select tests.logout();
insert into assignments (institute_id, batch_id, course_id, subject_id, title, due_at, max_marks, published_at)
  select tests.id('alpha'), tests.id('batchA'), course_id, tests.id('maths'), 'Sheet', now() + interval '1 day', 10, now()
  from batches where id = tests.id('batchA');
select is((select count(*)::int from notifications where kind = 'assignment' and user_id = tests.id('student')), 0, 'a muted kind is not sent');
select is((select count(*)::int from notifications where kind = 'assignment' and user_id = tests.id('parent')), 1, 'others still get it');
insert into attendance_sessions (institute_id, batch_id, subject_id, held_on, status, submitted_at)
  values (tests.id('alpha'), tests.id('batchA'), tests.id('maths'), current_date, 'submitted', now());
insert into attendance_records (institute_id, session_id, enrollment_id, status)
  select tests.id('alpha'), s.id, e.id, 'absent' from attendance_sessions s, enrollments e
  join students st on st.id = e.student_id where st.user_id = tests.id('student');
select is((select count(*)::int from notifications where kind = 'attendance'), 2, 'an absence reaches student and parent');

-- Fee reminders
select tests.login('accountant');
insert into fee_structures (institute_id, name, course_id, academic_year_id)
  values (tests.id('alpha'), 'Annual', tests.id('course'), tests.id('year'));
select tests.keep('fs', (select id from fee_structures));
insert into fee_structure_items (institute_id, fee_structure_id, name, amount) values (tests.id('alpha'), tests.id('fs'), 'Tuition', 300);
insert into fee_structure_terms (institute_id, fee_structure_id, due_on, amount) values
  (tests.id('alpha'), tests.id('fs'), current_date - 1, 100), (tests.id('alpha'), tests.id('fs'), current_date + 2, 100),
  (tests.id('alpha'), tests.id('fs'), current_date + 60, 100);
select set_fee_structure_status(tests.id('fs'), 'active');
select issue_batch_invoices(tests.id('fs'), tests.id('batchA'));
select throws_ok($$ select app.send_fee_reminders() $$, '42501', null, 'users cannot start the reminder job');
select tests.logout();
select is((select count(*)::int from notifications where user_id = tests.id('parent') and kind = 'fee'), 1, 'an invoice is announced');
select app.send_fee_reminders();
select is((select count(*)::int from notifications where user_id = tests.id('parent') and kind = 'fee'), 3, 'one reminder before and one after a due date');
select app.send_fee_reminders();
select is((select count(*)::int from notifications where user_id = tests.id('parent') and kind = 'fee'), 3, 'running the job again sends nothing');
select is((select count(*)::int from notifications where user_id = tests.id('teacher') and kind = 'fee'), 0, 'only the family is told');
-- The institute chooses the days
select tests.login('accountant');
update institute_settings set fee_reminder_days_before = '{60}';
select is((select fee_reminder_days_before from institute_settings), '{3}', 'an accountant cannot change the days');
select tests.login('admin');
select throws_ok($$ update institute_settings set fee_reminder_days_before = '{61}' $$, '23514', null, 'a day too far away is refused');
select throws_ok($$ update institute_settings set fee_reminder_days_after = '{0}' $$, '23514', null, 'and so is no day at all after it');
select throws_ok($$ update institute_settings set fee_reminder_days_after = '{1,null}' $$, '23514', null, 'and an empty one');
select lives_ok($$ update institute_settings set fee_reminder_days_before = '{60,3}', fee_reminder_days_after = '{}' $$, 'an administrator changes them');
select tests.logout();
select app.send_fee_reminders();
select is((select count(*)::int from notifications where user_id = tests.id('parent') and kind = 'fee'), 4, 'a new day sends its own reminder');
select app.send_fee_reminders();
select is((select count(*)::int from notifications where user_id = tests.id('parent') and kind = 'fee'), 4, 'once');
update institute_settings set fee_reminder_days_before = '{}' where institute_id = tests.id('alpha');
delete from notifications where kind = 'fee';
select app.send_fee_reminders();
select is((select count(*)::int from notifications where kind = 'fee' and institute_id = tests.id('alpha')), 0, 'no days, no reminders');
select * from finish();
rollback;
