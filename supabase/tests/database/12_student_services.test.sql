begin;
\ir helpers.psql
select no_plan();

-- Cards
select tests.login('admissions');
select is(issue_student_cards(tests.id('alpha'), array[tests.id('s1'), tests.id('s2')], current_date + 300), 2, 'cards for two students');
select is(issue_student_cards(tests.id('alpha'), array[tests.id('s1')], current_date + 300), 0, 'a working card is kept');
select tests.keep('card1', (select id from student_cards where student_id = tests.id('s1')));
select throws_ok($$ select issue_student_cards(tests.id('alpha'), array[tests.id('s1')], current_date) $$, 'P0001', 'invalid_input', 'the end is in the future');
select throws_ok($$ select issue_student_cards(tests.id('alpha'), '{}', current_date + 9) $$, 'P0001', 'invalid_input', 'nobody chosen');
select throws_ok($$ select revoke_student_card(tests.id('card1'), ' ') $$, 'P0001', 'invalid_input', 'blocking needs a reason');
select lives_ok($$ select revoke_student_card(tests.id('card1'), 'Lost') $$, 'a card is blocked');
select throws_ok($$ select revoke_student_card(tests.id('card1'), 'Lost') $$, 'P0001', 'invalid_state', 'once');
select is(issue_student_cards(tests.id('alpha'), array[tests.id('s1')], current_date + 300), 1, 'and replaced');
select is((select count(distinct token)::int from student_cards), 3, 'with a new code');
insert into student_documents (institute_id, student_id, kind, title, storage_path, mime_type, size_bytes)
  values (tests.id('alpha'), tests.id('s1'), 'photo', 'Photo', tests.id('alpha') || '/' || tests.id('s1') || '/p', 'image/png', 5),
    (tests.id('alpha'), tests.id('s1'), 'identity', 'Identity', tests.id('alpha') || '/' || tests.id('s1') || '/i', 'image/png', 5),
    (tests.id('alpha'), tests.id('s2'), 'photo', 'Photo', tests.id('alpha') || '/' || tests.id('s2') || '/p', 'image/png', 5);

-- Certificates
select tests.keep('cert', issue_certificate(tests.id('s1'), 'bonafide', 'Bonafide certificate', 'This is to certify that Student One studies here.'));
select matches((select certificate_no from certificates), '^CERT/\d{4}-\d{2}/00001$', 'a number');
select is((select snapshot -> 'student' ->> 'name' from certificates), 'Student One', 'the name of the day is kept');
select throws_ok($$ select issue_certificate(tests.id('s1'), 'degree', 'Title', 'A long enough text') $$, 'P0001', 'invalid_input', 'an unknown type');
select throws_ok($$ select issue_certificate(tests.id('s1'), 'other', 'Title', 'short') $$, 'P0001', 'invalid_input', 'a short text');
select throws_ok($$ update certificates set body = 'Something else entirely' $$, '42501', null, 'a certificate cannot be edited');
select throws_ok($$ select revoke_certificate(tests.id('cert'), '') $$, 'P0001', 'invalid_input', 'revoking needs a reason');

-- What the family sees
select tests.login('student');
select is((select count(*)::int from student_cards), 2, 'a student sees the own cards');
select results_eq($$ select kind from student_documents $$, $$ values ('photo') $$, 'and only the photo of the documents');
select is((select count(*)::int from certificates), 1, 'and the own certificate');
select tests.login('parent');
select is((select count(*)::int from student_cards where student_id <> tests.id('s1')), 0, 'a parent sees no other child');
select results_eq($$ select kind from student_documents $$, $$ values ('photo') $$, 'a parent sees the photo of the child');
select tests.login('student2');
select is((select count(*)::int from certificates), 0, 'another student sees no certificate');
select throws_ok($$ select issue_student_cards(tests.id('alpha'), array[tests.id('s2')], current_date + 9) $$, 'P0001', 'not_permitted', 'a student cannot issue');
select throws_ok($$ select revoke_student_card(tests.id('card1'), 'mine') $$, 'P0001', 'not_found', 'or block');
select throws_ok($$ select issue_certificate(tests.id('s2'), 'other', 'Title', 'A long enough text') $$, 'P0001', 'not_found', 'or certify');

-- Leave
select tests.login('parent');
select tests.keep('leave', request_leave(tests.id('s1'), current_date, current_date + 2, 'Fever'));
select throws_ok($$ select request_leave(tests.id('s1'), current_date + 2, current_date + 3, 'Again') $$, 'P0001', 'duplicate', 'days do not overlap');
select throws_ok($$ select request_leave(tests.id('s2'), current_date, current_date, 'Not mine') $$, 'P0001', 'not_found', 'not for another child');
select throws_ok($$ select request_leave(tests.id('s1'), current_date - 20, current_date - 19, 'Old') $$, 'P0001', 'invalid_input', 'not long ago');
select throws_ok($$ select request_leave(tests.id('s1'), current_date + 9, current_date + 8, 'Backwards') $$, 'P0001', 'invalid_input', 'the end follows the start');
select throws_ok($$ select decide_leave(tests.id('leave'), 'approved') $$, 'P0001', 'not_found', 'a parent cannot approve');
select tests.login('student2');
select is_empty($$ select 1 from leave_requests $$, 'another student sees nothing');
select throws_ok($$ select cancel_leave(tests.id('leave')) $$, 'P0001', 'not_found', 'and cancels nothing');
select tests.login('teacher2');
select is_empty($$ select 1 from leave_requests $$, 'a teacher of another batch sees nothing');
select throws_ok($$ select decide_leave(tests.id('leave'), 'approved') $$, 'P0001', 'not_found', 'and decides nothing');
select tests.login('accountant');
select is_empty($$ select 1 from leave_requests union all select 1 from student_cards union all select 1 from certificates $$, 'the accountant sees none of it');
select tests.login('outsider');
select is_empty($$ select 1 from leave_requests union all select 1 from student_cards union all select 1 from certificates $$, 'nor does another institute');
select is(issue_student_cards(tests.id('beta'), array[tests.id('s1')], current_date + 9), 0, 'a student of another institute gets no card');
select tests.login('teacher');
select is((select count(*)::int from notifications where link = '/leave'), 1, 'the teacher is told');
select throws_ok($$ select decide_leave(tests.id('leave'), 'rejected') $$, 'P0001', 'invalid_input', 'a rejection needs a reason');
select throws_ok($$ select decide_leave(tests.id('leave'), 'maybe') $$, 'P0001', 'invalid_input', 'an unknown decision');
select lives_ok($$ select decide_leave(tests.id('leave'), 'approved') $$, 'the teacher approves');
select throws_ok($$ select decide_leave(tests.id('leave'), 'rejected', 'Changed') $$, 'P0001', 'invalid_state', 'once');
select tests.login('parent');
select is((select count(*)::int from notifications where title = 'Leave approved'), 1, 'the parent is told');
select throws_ok($$ select cancel_leave(tests.id('leave')) $$, 'P0001', 'invalid_state', 'leave that started stays');
select tests.keep('leave2', request_leave(tests.id('s1'), current_date + 10, current_date + 11, 'Wedding'));
select lives_ok($$ select cancel_leave(tests.id('leave2')) $$, 'a pending one can be cancelled');
select lives_ok($$ select request_leave(tests.id('s1'), current_date + 10, current_date + 11, 'Wedding') $$, 'and sent again');
select throws_ok($$ update leave_requests set status = 'approved' $$, '42501', null, 'no direct edits');

-- Scanning a card for attendance
select tests.login('admissions');
select tests.keep('token1', (select token from student_cards where student_id = tests.id('s1') and revoked_at is null));
select tests.keep('blocked', (select token from student_cards where id = tests.id('card1')));
select tests.keep('token2', (select token from student_cards where student_id = tests.id('s2')));
select throws_ok($$ select scan_student_card(tests.id('token1'), tests.id('batchA'), tests.id('maths'), current_date) $$, 'P0001', 'not_permitted', 'the office takes no attendance');
select tests.login('teacher');
select is(scan_student_card(tests.id('token1'), tests.id('batchA'), tests.id('maths'), current_date), tests.id('e1'), 'the teacher finds the student');
select is_empty($$ select 1 from student_cards $$, 'but cannot list cards');
select throws_ok($$ select scan_student_card(tests.id('blocked'), tests.id('batchA'), tests.id('maths'), current_date) $$, 'P0001', 'invalid_state', 'a blocked card does not work');
select throws_ok($$ select scan_student_card(tests.id('token2'), tests.id('batchA'), tests.id('maths'), current_date) $$, 'P0001', 'invalid_input', 'a student of another batch');
select throws_ok($$ select scan_student_card(gen_random_uuid(), tests.id('batchA'), tests.id('maths'), current_date) $$, 'P0001', 'not_found', 'an unknown code');
select throws_ok($$ select scan_student_card(tests.id('token1'), tests.id('batchA'), tests.id('physics'), current_date) $$, 'P0001', 'not_permitted', 'not for a subject of someone else');
select tests.login('student');
select throws_ok($$ select scan_student_card(tests.id('token1'), tests.id('batchA'), tests.id('maths'), current_date) $$, 'P0001', 'not_permitted', 'a student cannot scan');
select tests.login('outsider');
select throws_ok($$ select scan_student_card(tests.id('token1'), tests.id('batchA'), tests.id('maths'), current_date) $$, 'P0001', 'not_permitted', 'nor can another institute');
select tests.logout();
update student_cards set issued_on = current_date - 9, valid_until = current_date - 1 where token = tests.id('token1');
select tests.login('teacher');
select throws_ok($$ select scan_student_card(tests.id('token1'), tests.id('batchA'), tests.id('maths'), current_date) $$, 'P0001', 'invalid_state', 'an expired card does not work');

select tests.logout();
set local role anon;
select throws_ok($$ select 1 from student_cards $$, '42501', null, 'a visitor reads no cards');
select throws_ok($$ select request_leave(tests.id('s1'), current_date, current_date, 'x y z') $$, '42501', null, 'and asks for nothing');
reset role;
select * from finish();
rollback;
