begin;
\ir helpers.psql
select no_plan();
select tests.login('admin');
insert into job_openings (institute_id, title) values (tests.id('alpha'), 'Physics teacher');
select tests.keep('job', (select id from job_openings));
select lives_ok($$ insert into job_applicants (institute_id, opening_id, full_name, phone, resume_path)
  values (tests.id('alpha'), tests.id('job'), 'Asha', '9000000001', tests.id('alpha') || '/' || tests.id('job') || '/cv') $$, 'an applicant with a resume');
select throws_ok($$ insert into job_applicants (institute_id, opening_id, full_name, phone) values (tests.id('alpha'), tests.id('job'), 'Asha', '9000000001') $$, '23505', null, 'once for each opening');
select throws_ok($$ insert into job_applicants (institute_id, opening_id, full_name, phone, resume_path)
  values (tests.id('alpha'), tests.id('job'), 'Ben', '9000000002', tests.id('beta') || '/x/cv') $$, '23514', null, 'a resume lies in the folder of the opening');
select throws_ok($$ update job_applicants set stage = 'interview' $$, '23514', null, 'an interview needs a time');
select lives_ok($$ update job_applicants set stage = 'interview', interview_at = now() $$, 'with a time it works');
select throws_ok($$ insert into job_openings (institute_id, title) values (tests.id('beta'), 'Other') $$, '42501', null, 'not for another institute');
select throws_ok($$ delete from job_applicants $$, '42501', null, 'nothing is deleted');
select lives_ok($$ insert into storage.objects (bucket_id, name) values ('recruitment', tests.id('alpha') || '/' || tests.id('job') || '/cv') $$, 'the resume is uploaded');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('recruitment', tests.id('alpha') || '/' || gen_random_uuid() || '/cv') $$, '42501', null, 'not to an unknown opening');

select tests.login('teacher');
select is_empty($$ select 1 from job_openings union all select 1 from job_applicants $$, 'a teacher sees no applicant');
select is_empty($$ select 1 from storage.objects where bucket_id = 'recruitment' $$, 'and no resume');
select throws_ok($$ insert into job_openings (institute_id, title) values (tests.id('alpha'), 'Mine') $$, '42501', null, 'and opens no job');
select tests.login('accountant');
select is_empty($$ select 1 from job_openings union all select 1 from job_applicants $$, 'nor does the accountant');
select tests.login('outsider');
select is_empty($$ select 1 from job_openings union all select 1 from job_applicants $$, 'nor another institute');
select is_empty($$ select 1 from storage.objects where bucket_id = 'recruitment' $$, 'which cannot open the resume');
select tests.logout();
set local role anon;
select throws_ok($$ select 1 from job_applicants $$, '42501', null, 'a visitor reads nothing');
reset role;
select * from finish();
rollback;
