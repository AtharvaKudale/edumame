begin;
\ir helpers.psql
select no_plan();

select tests.login('admissions');
select lives_ok($$ insert into enquiries (institute_id, prospect_name, phone, course_id)
  values (tests.id('alpha'), 'Asha Rao', '+91 98000 00001', tests.id('course')) $$, 'staff record an enquiry');
select is((select count(*)::int from find_enquiry_matches(tests.id('alpha'), '098000-00001')), 1,
  'a repeated phone number is found in any format');
select lives_ok($$ insert into admission_applications (institute_id, enquiry_id, applicant_name, date_of_birth,
    guardian_name, guardian_phone, course_id, academic_year_id)
  select tests.id('alpha'), id, 'Asha Rao', '2011-03-04', 'Ravi Rao', '9800000001', tests.id('course'), tests.id('year')
  from enquiries $$, 'staff create an application');
select is((select status from enquiries), 'applied', 'the enquiry moves to applied');
select isnt((select application_no from admission_applications), '', 'the application has a number');

do $$ begin perform tests.keep('app', (select id from admission_applications)); end $$;
select throws_ok($$ select convert_application(tests.id('app'), tests.id('batchA')) $$, 'P0001', 'invalid_state',
  'an unapproved application cannot convert');
select throws_ok($$ update admission_applications set status = 'approved' $$, '42501', null,
  'status cannot be written directly');
select lives_ok($$ select move_application(tests.id('app'), 'under_review') $$, 'staff start the review');
select throws_ok($$ select decide_application(tests.id('app'), 'approved') $$, 'P0001', 'not_permitted',
  'admission staff cannot approve');

select tests.login('outsider');
select throws_ok($$ select decide_application(tests.id('app'), 'approved') $$, 'P0001', 'not_found',
  'an outsider cannot approve');
select tests.login('admin');
select throws_ok($$ select decide_application(tests.id('app'), 'rejected') $$, 'P0001', 'invalid_input',
  'a rejection needs a reason');
select lives_ok($$ select decide_application(tests.id('app'), 'approved') $$, 'an administrator approves');

select tests.login('admissions');
select throws_ok($$ update admission_applications set applicant_name = 'Other' $$, 'P0001', 'invalid_state',
  'a decided application is locked');
select lives_ok($$ select convert_application(tests.id('app'), tests.id('batchA')) $$, 'an approved application converts');
select is((select count(*)::int from students where full_name = 'Asha Rao'), 1, 'one student exists');
select is(convert_application(tests.id('app'), tests.id('batchA')),
  (select id from students where full_name = 'Asha Rao'), 'a repeat returns the same student');
select is((select count(*)::int from students where full_name = 'Asha Rao'), 1, 'and creates nothing');
select is((select count(*)::int from enrollments e join students s on s.id = e.student_id
  where s.full_name = 'Asha Rao' and e.batch_id = tests.id('batchA')), 1, 'the student is enrolled');
select is((select count(*)::int from student_guardians sg join students s on s.id = sg.student_id
  where s.full_name = 'Asha Rao' and sg.is_primary), 1, 'the guardian is linked');
select is((select status from enquiries), 'admitted', 'the enquiry is closed as admitted');

-- Lookalike
insert into admission_applications (institute_id, applicant_name, date_of_birth, guardian_name, guardian_phone,
  course_id, academic_year_id)
  values (tests.id('alpha'), ' asha  RAO', '2011-03-04', 'Ravi Rao', '9800000001', tests.id('course'), tests.id('year'));
do $$ begin perform tests.keep('app2', (select id from admission_applications where status = 'submitted')); end $$;
select move_application(tests.id('app2'), 'under_review');
select tests.login('admin');
select decide_application(tests.id('app2'), 'approved');
select throws_ok($$ select convert_application(tests.id('app2'), tests.id('batchA')) $$, 'P0001', 'duplicate',
  'a lookalike student stops the conversion');
select throws_ok($$ select convert_application(tests.id('app2'), tests.id('batchB'), null, true) $$, 'P0001',
  'limit_exceeded', 'a full batch refuses');
select is((select count(*)::int from students where app.name_key(full_name) = 'asha rao'), 1,
  'a failed conversion leaves nothing behind');
select lives_ok($$ select convert_application(tests.id('app2'), tests.id('batchA'), null, true) $$,
  'a confirmed new student converts');
select is((select count(*)::int from guardians where full_name = 'Ravi Rao'), 1, 'the same guardian is reused');

-- Enrollment changes
select throws_ok($$ select change_enrollment(tests.id('e1'), tests.id('batchB'), 'active', 'Move') $$, 'P0001',
  'limit_exceeded', 'a transfer respects capacity');
update batches set capacity = 5 where id = tests.id('batchB');
select throws_ok($$ select change_enrollment(tests.id('e1'), tests.id('batchB'), 'active', ' ') $$, 'P0001',
  'invalid_input', 'a transfer needs a reason');
select lives_ok($$ select change_enrollment(tests.id('e1'), tests.id('batchB'), 'active', 'Timing') $$, 'a transfer works');
select is((select from_batch_id from enrollment_history where enrollment_id = tests.id('e1')), tests.id('batchA'),
  'history keeps the old batch');

-- Family scope
select tests.login('parent');
select results_eq($$ select full_name from students $$, array['Student One'], 'a parent sees the linked child only');
select is((select count(*)::int from enquiries) + (select count(*)::int from admission_applications)
  + (select count(*)::int from student_documents), 0, 'a parent sees no admissions data');
select throws_ok($$ insert into student_guardians (institute_id, student_id, guardian_id)
  values (tests.id('alpha'), tests.id('s2'), tests.id('guardian')) $$, '42501', null, 'a parent cannot link a child');
update students set full_name = 'Changed';
select is((select full_name from students), 'Student One', 'a parent cannot edit a student');
select tests.login('admin');
delete from student_guardians where student_id = tests.id('s1');
select tests.login('parent');
select is((select count(*)::int from students), 0, 'removing the link ends access');
select tests.login('student');
select results_eq($$ select full_name from students $$, array['Student One'], 'a student sees only themselves');
select tests.login('accountant');
select is((select count(*)::int from enquiries), 0, 'an accountant sees no enquiries');

-- Invitations
select tests.login('admin');
select throws_ok($$ select prepare_invitation(tests.id('alpha'), 'member', null, 'x@example.test', 'X', array['student']) $$,
  'P0001', 'invalid_input', 'students are invited from their record');
select is(prepare_invitation(tests.id('alpha'), 'member', null, ' New@Example.test ', 'New', array['teacher']) ->> 'email',
  'new@example.test', 'a member invitation is prepared');
select throws_ok($$ select complete_invitation(tests.id('alpha'), 'member', null, tests.id('outsider'),
  array['administrator'], null) $$, '42501', null, 'signed-in users cannot complete an invitation');
select tests.login('teacher');
select throws_ok($$ select prepare_invitation(tests.id('alpha'), 'member', null, 'x@example.test', 'X', array['teacher']) $$,
  'P0001', 'not_permitted', 'a teacher cannot invite');

-- Files
select tests.logout();
insert into storage.objects (bucket_id, name)
  values ('student-documents', tests.id('alpha') || '/' || tests.id('s1') || '/a.pdf');
select tests.login('admissions');
select is((select count(*)::int from storage.objects), 1, 'admission staff reach student files');
select throws_ok($$ insert into storage.objects (bucket_id, name)
  values ('student-documents', tests.id('beta') || '/' || tests.id('s1') || '/b.pdf') $$, '42501', null,
  'nobody uploads into another institute');
select tests.login('teacher');
select is((select count(*)::int from storage.objects), 0, 'a teacher reaches no student files');
select tests.login('outsider');
select is((select count(*)::int from storage.objects), 0, 'an outsider reaches no files');
select is((select count(*)::int from students) + (select count(*)::int from guardians)
  + (select count(*)::int from enrollments), 0, 'an outsider sees no students');
select * from finish();
rollback;
