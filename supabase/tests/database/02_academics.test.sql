begin;
\ir helpers.psql
select no_plan();

select tests.login('admin');
select throws_ok($$ insert into academic_years (institute_id, name, starts_on, ends_on)
  values (tests.id('alpha'), 'Clash', current_date, current_date + 300) $$, '23P01', null, 'years cannot overlap');
select throws_ok($$ insert into academic_terms (institute_id, academic_year_id, name, starts_on, ends_on)
  values (tests.id('alpha'), tests.id('year'), 'T', current_date, current_date + 900) $$, 'P0001', 'invalid_input',
  'a term must lie inside its year');
select throws_ok($$ insert into batches (institute_id, course_id, academic_year_id, name)
  values (tests.id('beta'), tests.id('course'), tests.id('year'), 'X') $$, '42501', null,
  'an administrator cannot write into another institute');
select throws_ok($$ insert into courses (institute_id, code, name) values (tests.id('alpha'), 'C1', 'Again') $$,
  '23505', null, 'course codes are unique');
select throws_ok($$ delete from course_subjects where subject_id = tests.id('maths') $$, '23503', null,
  'a subject with allocations cannot be removed from the course');
select lives_ok($$ insert into subjects (institute_id, code, name) values (tests.id('alpha'), 'ART', 'Art') $$,
  'an administrator adds a subject');
select throws_ok($$ insert into teacher_assignments (institute_id, staff_id, batch_id, subject_id)
  select tests.id('alpha'), tests.id('staff:teacher'), tests.id('batchA'), id from subjects where code = 'ART' $$,
  '23503', null, 'a teacher cannot be allocated a subject outside the course');

-- Even the owner role cannot link across institutes.
select tests.logout();
select throws_ok($$ insert into batches (institute_id, course_id, academic_year_id, name)
  values (tests.id('beta'), tests.id('course'), tests.id('year'), 'X') $$, '23503', null,
  'foreign keys refuse a cross-institute batch');

select tests.login('teacher');
select results_eq($$ select name from batches $$, array['A'], 'a teacher sees allocated batches only');
select results_eq($$ select full_name from students $$, array['Student One'], 'a teacher sees students of those batches');
select throws_ok($$ insert into courses (institute_id, code, name) values (tests.id('alpha'), 'Z', 'Z') $$,
  '42501', null, 'a teacher cannot add a course');
select is((select count(*)::int from list_teachers(tests.id('alpha'))), 0, 'a teacher cannot list staff');

select tests.login('admin');
select lives_ok($$ update teacher_assignments set ends_on = current_date - 1 where staff_id = tests.id('staff:teacher') $$,
  'an administrator ends an allocation');
select tests.login('teacher');
select is((select count(*)::int from batches), 0, 'access closes when the allocation ends');
select is((select count(*)::int from students), 0, 'students close with it');

select tests.login('student');
select results_eq($$ select name from batches $$, array['A'], 'a student sees the enrolled batch only');
select tests.login('outsider');
select is((select count(*)::int from courses) + (select count(*)::int from batches)
  + (select count(*)::int from academic_years) + (select count(*)::int from subjects), 0,
  'an outsider sees no academic data of alpha');
select * from finish();
rollback;
