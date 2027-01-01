begin;
\ir helpers.psql
select no_plan();

create function tests.visitor() returns void language plpgsql as $$
begin
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
end $$;
create function tests.request(p_change jsonb default '{}') returns jsonb language sql as $$
  select '{"kind":"student","full_name":"Nila Rao","email":"nila@example.test","date_of_birth":"2011-03-04",
    "guardian_name":"Ravi Rao","guardian_phone":"9800000001","guardian_email":"ravi@example.test","relationship":"father"}'::jsonb || p_change
$$;
create function tests.parent(p_change jsonb default '{}') returns jsonb language sql as $$
  select '{"kind":"parent","full_name":"Mira Two","email":"mira@example.test","phone":"9800000002","relationship":"mother",
    "child_name":"Student Two","child_date_of_birth":"2010-02-02"}'::jsonb || p_change
$$;
create function tests.staff(p_change jsonb default '{}') returns jsonb language sql as $$
  select '{"kind":"staff","full_name":"Tom New","email":"tom@example.test","phone":"9800000003","position_wanted":"Chemistry teacher"}'::jsonb || p_change
$$;
grant execute on all functions in schema tests to public;

-- Visitors
select tests.visitor();
select is((select count(*)::int from list_join_institutes() where slug like 'test-%'), 0, 'no institute is listed by default');
select is(get_join_page('test-alpha'), null, 'a closed institute has no page');
select throws_ok($$ select submit_join_request('test-alpha', tests.request()) $$, 'P0001', 'not_found',
  'a closed institute takes no requests');
select tests.login('admissions');
update institute_settings set accepts_join_requests = true;
select tests.logout();
select is((select count(*)::int from institute_settings where accepts_join_requests and institute_id in (tests.id('alpha'), tests.id('beta'))), 0,
  'admission staff cannot open the page');
select tests.login('admin');
select lives_ok($$ update institute_settings set accepts_join_requests = true $$, 'an administrator opens the page');

select tests.visitor();
select results_eq($$ select slug from list_join_institutes() where slug like 'test-%' $$, array['test-alpha'],
  'only the open institute is listed');
select is(get_join_page('test-alpha') -> 'courses' -> 0 ->> 'name', 'Course', 'the page offers the courses');
select lives_ok($$ select tests.keep('token', submit_join_request('test-alpha', tests.request())) $$, 'a student asks to join');
select is(get_join_request(tests.id('token')) ->> 'status', 'pending', 'the link shows the status');
select is(position('Nila' in get_join_request(tests.id('token'))::text), 0, 'the link shows no name');
select is(get_join_request(gen_random_uuid()), null, 'an unknown link shows nothing');
select throws_ok($$ select * from join_requests $$, '42501', null, 'a visitor reads no requests');
select throws_ok($$ select submit_join_request('test-beta', tests.request()) $$, 'P0001', 'not_found', 'another institute stays closed');
select throws_ok($$ select submit_join_request('test-alpha', tests.request('{"email":null,"guardian_email":null}')) $$,
  'P0001', 'invalid_input', 'someone needs an email address');
select throws_ok($$ select submit_join_request('test-alpha', tests.request('{"guardian_email":"Nila@example.test"}')) $$,
  'P0001', 'invalid_input', 'student and guardian need different addresses');
select throws_ok($$ select submit_join_request('test-alpha', tests.request('{"date_of_birth":"2999-01-01"}')) $$,
  'P0001', 'invalid_input', 'nobody is born in the future');
select throws_ok($$ select submit_join_request('test-alpha', tests.request('{"date_of_birth":"soon"}')) $$,
  'P0001', 'invalid_input', 'a date must be a date');
select throws_ok($$ select submit_join_request('test-alpha', tests.request(jsonb_build_object('course_id', gen_random_uuid()))) $$,
  'P0001', 'invalid_input', 'the course must be offered');
select throws_ok($$ select submit_join_request('test-alpha', tests.request('{"kind":"administrator"}')) $$,
  'P0001', 'invalid_input', 'the kind is one of three');
select throws_ok($$ select submit_join_request('test-alpha', tests.parent('{"child_name":" "}')) $$, 'P0001', 'invalid_input',
  'a parent names the child');
select throws_ok($$ select submit_join_request('test-alpha', '[]') $$, 'P0001', 'invalid_input', 'a list is refused');
select throws_ok($$ select submit_join_request('test-alpha', null) $$, 'P0001', 'invalid_input', 'nothing is refused');
select lives_ok($$ select submit_join_request('test-alpha', tests.request('{"email":"x@example.test","status":"approved","decision_reason":"me"}')) $$,
  'extra values are accepted');
select tests.logout();
select is((select status || coalesce(decision_reason, '') from join_requests where email = 'x@example.test'), 'pending',
  'but ignored, so a visitor cannot approve themselves');
delete from join_requests where email = 'x@example.test';

select tests.visitor();
select submit_join_request('test-alpha', tests.request('{"full_name":"Two"}'));
select submit_join_request('test-alpha', tests.request('{"full_name":"Three"}'));
select throws_ok($$ select submit_join_request('test-alpha', tests.request()) $$, 'P0001', 'limit_exceeded',
  'three requests of one address may wait');
select lives_ok($$ select tests.keep('tokenP', submit_join_request('test-alpha', tests.parent())) $$, 'a parent asks');
select lives_ok($$ select tests.keep('tokenS', submit_join_request('test-alpha', tests.staff())) $$, 'a teacher asks');

-- Who sees them
select tests.logout();
do $$ begin
  perform tests.keep('req', (select id from join_requests where token = tests.id('token')));
  perform tests.keep('req2', (select id from join_requests where full_name = 'Two'));
  perform tests.keep('req3', (select id from join_requests where full_name = 'Three'));
  perform tests.keep('reqP', (select id from join_requests where token = tests.id('tokenP')));
  perform tests.keep('reqS', (select id from join_requests where token = tests.id('tokenS')));
end $$;
select is((select count(*)::int from notifications where kind = 'join_request' and user_id = tests.id('admin')), 6,
  'administrators hear of every request');
select is((select count(*)::int from notifications where kind = 'join_request' and user_id = tests.id('admissions')), 5,
  'admission staff do not hear of staff requests');
select is((select count(*)::int from notifications where kind = 'join_request'
  and user_id in (tests.id('teacher'), tests.id('outsider'), tests.id('student'))), 0, 'nobody else hears of them');
select tests.login('admin');
select is((select count(*)::int from join_requests), 5, 'administrators see all');
select throws_ok($$ select token from join_requests $$, '42501', null, 'the private link stays private');
select throws_ok($$ update join_requests set status = 'approved' $$, '42501', null, 'nobody writes directly');
select tests.login('admissions');
select is((select count(*)::int from join_requests), 4, 'admission staff see no staff requests');
select throws_ok($$ select reject_join_request(tests.id('reqS'), 'No') $$, 'P0001', 'not_found', 'nor decide them');
select tests.login('outsider');
select is((select count(*)::int from join_requests), 0, 'another institute sees none');
select throws_ok($$ select reject_join_request(tests.id('req'), 'No') $$, 'P0001', 'not_found', 'nor decides them');
select tests.login('teacher');
select is((select count(*)::int from join_requests), 0, 'a teacher sees none');
select throws_ok($$ select admit_join_request(tests.id('req'), tests.id('batchA')) $$, 'P0001', 'not_found', 'nor admits');

-- Students
select tests.login('admissions');
select throws_ok($$ select admit_join_request(tests.id('req'), tests.id('batchA')) $$, 'P0001', 'not_permitted',
  'admission staff cannot skip the approval');
select lives_ok($$ select tests.keep('app', forward_join_request(tests.id('req2'), tests.id('course'), tests.id('year'))) $$,
  'admission staff make an application');
select is((select status from admission_applications where id = tests.id('app')), 'submitted', 'which waits for its review');
select is((select source from enquiries), 'website', 'the reports know where the person came from');
select throws_ok($$ select forward_join_request(tests.id('req2'), tests.id('course'), tests.id('year')) $$, 'P0001',
  'invalid_state', 'a request is used once');
select throws_ok($$ select forward_join_request(tests.id('req3'), null, tests.id('year')) $$, 'P0001', 'invalid_input',
  'an application needs a course');
select tests.login('admin');
select throws_ok($$ select admit_join_request(tests.id('req'), tests.id('batchB')) $$, 'P0001', 'limit_exceeded', 'a full batch refuses');
select is((select count(*)::int from admission_applications where applicant_name = 'Nila Rao'), 0, 'and leaves nothing behind');
select lives_ok($$ select tests.keep('nila', admit_join_request(tests.id('req'), tests.id('batchA'))) $$, 'an administrator admits in one step');
select is((select full_name || ' ' || email from students where id = tests.id('nila')), 'Nila Rao nila@example.test', 'the student exists');
select is((select g.email from guardians g join student_guardians s on s.guardian_id = g.id where s.student_id = tests.id('nila')),
  'ravi@example.test', 'with the guardian');
select is((select count(*)::int from enrollments where student_id = tests.id('nila') and batch_id = tests.id('batchA')), 1, 'in the batch');
select is((select student_id from join_requests where id = tests.id('req')), tests.id('nila'), 'the request leads to the student');
update batches set capacity = 2 where id = tests.id('batchA');
select throws_ok($$ select admit_join_request(tests.id('req3'), tests.id('batchA')) $$, 'P0001', 'limit_exceeded',
  'a batch that filled up refuses');
select throws_ok($$ select reject_join_request(tests.id('req3'), ' ') $$, 'P0001', 'invalid_input', 'a refusal needs a reason');
select lives_ok($$ select reject_join_request(tests.id('req3'), 'The batch is full') $$, 'a request is refused');

-- Parents
select throws_ok($$ select approve_parent_request(tests.id('reqP'), gen_random_uuid()) $$, 'P0001', 'not_found', 'the child must exist');
select lives_ok($$ select tests.keep('mira', approve_parent_request(tests.id('reqP'), tests.id('s2'))) $$, 'a parent is linked');
select is((select relationship || ' ' || is_primary from student_guardians where guardian_id = tests.id('mira') and student_id = tests.id('s2')),
  'mother true', 'as the first guardian');
select is(prepare_invitation(tests.id('alpha'), 'guardian', tests.id('mira'), null, null, null) ->> 'email', 'mira@example.test',
  'and can be invited');
select tests.visitor();
select submit_join_request('test-alpha', tests.parent('{"email":"thief@example.test"}'));
select submit_join_request('test-alpha', tests.parent('{"full_name":"Parent One","phone":"+91 90000 00001","email":"one@example.test"}'));
select tests.logout();
do $$ begin
  perform tests.keep('thief', (select id from join_requests where email = 'thief@example.test'));
  perform tests.keep('one', (select id from join_requests where email = 'one@example.test'));
end $$;
update student_guardians set has_portal_access = false where guardian_id = tests.id('guardian');
select tests.login('admin');
select throws_ok($$ select approve_parent_request(tests.id('thief'), tests.id('s2')) $$, 'P0001', 'duplicate',
  'a known guardian with another address is not replaced');
select throws_ok($$ select approve_parent_request(tests.id('one'), tests.id('s1')) $$, 'P0001', 'invalid_state',
  'a blocked guardian stays blocked');
select is((select email from guardians where id = tests.id('guardian')), null, 'and nothing of the guardian changed');

-- Staff
select throws_ok($$ select approve_staff_request(tests.id('reqS')) $$, 'P0001', 'invalid_state', 'the invitation comes first');
select tests.logout();
select tests.member('tom', 'alpha', 'teacher');
update auth.users set email = 'tom@example.test' where id = tests.id('tom');
select tests.login('admin');
select lives_ok($$ select approve_staff_request(tests.id('reqS')) $$, 'then the request is approved');

-- What the visitors see now
select tests.visitor();
select is(get_join_request(tests.id('token')) ->> 'status', 'approved', 'the student reads that it is approved');
select tests.logout();
do $$ begin
  perform tests.keep('token2', (select token from join_requests where id = tests.id('req2')));
  perform tests.keep('token3', (select token from join_requests where id = tests.id('req3')));
end $$;
select tests.visitor();
select is(get_join_request(tests.id('token2')) ->> 'status', 'in_admission', 'an application is in admission');
select is(get_join_request(tests.id('token3')) ->> 'reason', 'The batch is full', 'a refusal shows its reason');
select tests.login('admin');
select move_application(tests.id('app'), 'under_review');
select decide_application(tests.id('app'), 'rejected', 'An internal remark');
select tests.visitor();
select is(get_join_request(tests.id('token2')) ->> 'status', 'rejected', 'the decision of the admission reaches the link');
select is(get_join_request(tests.id('token2')) ->> 'reason', null, 'without the internal remark');

-- The limit for an hour
select tests.logout();
insert into join_requests (institute_id, kind, full_name, email, phone, position_wanted)
  select tests.id('alpha'), 'staff', 'Bulk', 'bulk' || n || '@example.test', '9800000009', 'Any' from generate_series(1, 60) n;
select tests.visitor();
select throws_ok($$ select submit_join_request('test-alpha', tests.staff('{"email":"late@example.test"}')) $$, 'P0001',
  'limit_exceeded', 'a flood stops');
select throws_ok($$ select finish_onboarding() $$, '42501', null, 'a visitor has no first sign-in');

-- The first sign-in
select tests.login('teacher');
select is((select onboarded_at from profiles where id = tests.id('teacher')), null, 'a new account is not introduced yet');
select throws_ok($$ update profiles set onboarded_at = now() $$, '42501', null, 'the mark is not written directly');
select lives_ok($$ select finish_onboarding() $$, 'the introduction ends');
select isnt((select onboarded_at from profiles where id = tests.id('teacher')), null, 'and is remembered');
select tests.logout();
select is((select onboarded_at from profiles where id = tests.id('teacher2')), null, 'for this account only');
select * from finish();
rollback;
