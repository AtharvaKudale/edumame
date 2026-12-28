begin;
\ir helpers.psql
select no_plan();
create function pg_temp.mark(p_status text, p_day date default current_date, p_staff text default 'staff_teacher') returns int
language plpgsql as $$ begin return public.save_staff_attendance(tests.id('alpha'), p_day,
  jsonb_build_array(jsonb_build_object('staff_id', tests.id(p_staff), 'status', p_status))); end $$;
grant execute on function pg_temp.mark(text, date, text) to authenticated;
select tests.keep('staff_teacher', (select id from staff_profiles where user_id = tests.id('teacher')));
select tests.keep('staff_teacher2', (select id from staff_profiles where user_id = tests.id('teacher2')));
select isnt(tests.id('staff_teacher'), null, 'the teacher has a staff record');

-- Attendance
select tests.login('teacher');
select throws_ok($$ select pg_temp.mark('present') $$, 'P0001', 'not_permitted', 'a teacher does not mark staff');
select tests.login('admin');
select is(pg_temp.mark('present'), 1, 'an administrator does');
select is(pg_temp.mark('present'), 0, 'the same again changes nothing');
select is(pg_temp.mark('half_day'), 1, 'a correction');
select is(pg_temp.mark('absent', current_date - 1, 'staff_teacher2'), 1, 'another day');
select throws_ok($$ select pg_temp.mark('present', current_date + 2) $$, 'P0001', 'invalid_input', 'not the future');
select throws_ok($$ select pg_temp.mark('asleep') $$, 'P0001', 'invalid_input', 'an unknown status');
select throws_ok($$ select save_staff_attendance(tests.id('alpha'), current_date, '[]') $$, 'P0001', 'invalid_input', 'an empty list');
select throws_ok($$ select save_staff_attendance(tests.id('beta'), current_date, '[]') $$, 'P0001', 'not_permitted', 'not another institute');
select throws_ok($$ update staff_attendance set status = 'present' $$, '42501', null, 'no direct edits');
select tests.login('outsider');
select throws_ok($$ select save_staff_attendance(tests.id('beta'), current_date, jsonb_build_array(jsonb_build_object('staff_id', tests.id('staff_teacher'), 'status', 'present'))) $$, 'P0001', 'invalid_input', 'nor staff of another institute');
select is_empty($$ select 1 from staff_attendance $$, 'and it cannot read them');
select tests.login('teacher');
select results_eq($$ select status from staff_attendance $$, $$ values ('half_day') $$, 'a teacher sees only the own days');
select results_eq($$ select half_day, absent from staff_attendance_summary(tests.id('alpha'), current_date - 1, current_date) $$, $$ values (1, 0) $$, 'also in the summary');
select tests.login('student');
select is_empty($$ select 1 from staff_attendance $$, 'a student sees none');

select tests.login('admin');
select is((select count(*)::int from staff_attendance_summary(tests.id('alpha'), current_date - 1, current_date)), 2, 'an administrator sees everyone');

-- Leave
select tests.login('teacher');
select tests.keep('leave', request_staff_leave(tests.id('alpha'), 'casual', current_date + 3, current_date + 4, 'Family event'));
select throws_ok($$ select request_staff_leave(tests.id('alpha'), 'sick', current_date + 4, current_date + 5, 'Again') $$, 'P0001', 'duplicate', 'days do not overlap');
select throws_ok($$ select request_staff_leave(tests.id('alpha'), 'party', current_date + 9, current_date + 9, 'Reason') $$, 'P0001', 'invalid_input', 'an unknown type');
select throws_ok($$ select request_staff_leave(tests.id('beta'), 'sick', current_date, current_date, 'Reason') $$, 'P0001', 'not_permitted', 'not at another institute');
select throws_ok($$ select decide_staff_leave(tests.id('leave'), 'approved') $$, 'P0001', 'not_found', 'a teacher does not decide');
select tests.login('teacher2');
select is_empty($$ select 1 from staff_leave_requests $$, 'a colleague sees nothing');
select throws_ok($$ select cancel_staff_leave(tests.id('leave')) $$, 'P0001', 'not_found', 'and cancels nothing');
select tests.login('student');
select throws_ok($$ select request_staff_leave(tests.id('alpha'), 'sick', current_date, current_date, 'Reason') $$, 'P0001', 'not_permitted', 'a student is not staff');
select tests.login('admin');
select is((select count(*)::int from notifications where link = '/staff-leave'), 1, 'the administrator is told');
select throws_ok($$ select decide_staff_leave(tests.id('leave'), 'rejected') $$, 'P0001', 'invalid_input', 'a rejection needs a reason');
select lives_ok($$ select decide_staff_leave(tests.id('leave'), 'approved') $$, 'approved');
select throws_ok($$ select decide_staff_leave(tests.id('leave'), 'approved') $$, 'P0001', 'invalid_state', 'once');
select tests.login('teacher');
select is((select count(*)::int from notifications where title = 'Leave approved'), 1, 'the teacher is told');
select lives_ok($$ select cancel_staff_leave(tests.id('leave')) $$, 'leave that has not started can be cancelled');

-- Own leave of an administrator
select tests.logout();
insert into staff_profiles (institute_id, user_id, employee_no) values (tests.id('alpha'), tests.id('admin'), 'ADM-1') on conflict do nothing;
select tests.login('admin');
select tests.keep('own', request_staff_leave(tests.id('alpha'), 'casual', current_date, current_date, 'Own leave'));
select lives_ok($$ select decide_staff_leave(tests.id('own'), 'rejected', 'No cover') $$, 'the only administrator decides about the own leave');
select tests.logout();
insert into membership_roles (institute_id, membership_id, role_key)
  select institute_id, id, 'administrator' from institute_memberships where user_id = tests.id('accountant');
select tests.login('admin');
select tests.keep('own2', request_staff_leave(tests.id('alpha'), 'casual', current_date, current_date, 'Own leave'));
select throws_ok($$ select decide_staff_leave(tests.id('own2'), 'approved') $$, 'P0001', 'not_permitted', 'with two, the other one decides');

select tests.logout();
set local role anon;
select throws_ok($$ select 1 from staff_attendance $$, '42501', null, 'a visitor reads nothing');
select throws_ok($$ select cancel_staff_leave(gen_random_uuid()) $$, '42501', null, 'and calls nothing');
reset role;
select * from finish();
rollback;
