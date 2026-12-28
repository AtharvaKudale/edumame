begin;
\ir helpers.psql
select no_plan();

select is(round(app.distance_m(18.5204, 73.8567, 18.5304, 73.8567))::int, 1112, 'a hundredth of a degree north');

select tests.login('student');
select throws_ok($$ select check_in(18.52, 73.85, 10) $$, 'P0001', 'invalid_state', 'no place, no check-in');
select throws_ok($$ insert into check_in_places (institute_id, name, latitude, longitude) values (tests.id('alpha'), 'Home', 1, 1) $$, '42501', null, 'a student sets no place');
select tests.login('teacher');
select throws_ok($$ insert into check_in_places (institute_id, name, latitude, longitude) values (tests.id('alpha'), 'Home', 1, 1) $$, '42501', null, 'nor does a teacher');

select tests.login('admin');
select lives_ok($$ insert into check_in_places (institute_id, name, latitude, longitude, radius_m) values (tests.id('alpha'), 'Main building', 18.52, 73.85, 100) $$, 'an administrator does');
select throws_ok($$ insert into check_in_places (institute_id, name, latitude, longitude, radius_m) values (tests.id('alpha'), 'World', 1, 1, 50000) $$, '23514', null, 'the radius has a limit');
select throws_ok($$ insert into check_in_places (institute_id, name, latitude, longitude) values (tests.id('beta'), 'Other', 1, 1) $$, '42501', null, 'not for another institute');
select throws_ok($$ select check_in(18.52, 73.85, 10) $$, 'P0001', 'not_permitted', 'staff do not check in as students');

select tests.login('parent');
select throws_ok($$ select check_in(18.52, 73.85, 10) $$, 'P0001', 'not_permitted', 'a parent cannot check in for a child');

select tests.login('student');
select throws_ok($$ select check_in(18.53, 73.85, 10) $$, 'P0001', 'invalid_state', 'too far away');
select throws_ok($$ select check_in(18.52, 73.85, 900) $$, 'P0001', 'invalid_state', 'not exact enough');
select throws_ok($$ select check_in(118, 73.85, 10) $$, 'P0001', 'invalid_input', 'not a location');
select throws_ok($$ select check_in(null, 73.85, 10) $$, 'P0001', 'invalid_input', 'no location');
select throws_ok($$ select check_in('NaN', 73.85, 10) $$, 'P0001', 'invalid_input', 'not a number');
select throws_ok($$ select check_in(18.52, 73.85, 'NaN') $$, 'P0001', 'invalid_state', 'an accuracy that is not a number');
select is_empty($$ select 1 from student_check_ins $$, 'nothing was stored so far');
select isnt(check_in(18.5203, 73.85, 20), null, 'a student at the building checks in');
select is(check_in(18.5203, 73.85, 20), (select created_at from student_check_ins), 'the first time of the day counts');
select is((select distance_m from student_check_ins), 33, 'only the distance is stored');
select throws_ok($$ insert into student_check_ins (institute_id, student_id, place_id, held_on, distance_m) select tests.id('alpha'), tests.id('s1'), id, current_date - 1, 1 from check_in_places $$, '42501', null, 'no direct entries');

select tests.login('student2');
select is_empty($$ select 1 from student_check_ins $$, 'another student does not see it');
select tests.login('parent');
select is((select count(*)::int from student_check_ins), 1, 'the parent does');
select tests.login('teacher');
select is((select count(*)::int from student_check_ins), 1, 'and the teacher');
select is_empty($$ select 1 from attendance_records $$, 'a check-in is not attendance');
select tests.login('teacher2');
select is_empty($$ select 1 from student_check_ins $$, 'a teacher of another batch does not');
select tests.login('accountant');
select is_empty($$ select 1 from student_check_ins $$, 'nor the accountant');
select tests.login('outsider');
select is_empty($$ select 1 from student_check_ins union all select 1 from check_in_places $$, 'nor another institute');

select tests.logout();
set local role anon;
select throws_ok($$ select check_in(18.52, 73.85, 10) $$, '42501', null, 'a visitor cannot check in');
reset role;
select * from finish();
rollback;
