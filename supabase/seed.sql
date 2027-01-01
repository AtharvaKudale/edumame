-- Synthetic data for local development only. `supabase db reset` loads it.
-- Never run this file against a hosted project: the password below is public.
set search_path = public, extensions;

create function pg_temp.person(p_email text, p_name text) returns uuid language plpgsql as $$
declare v_id uuid := gen_random_uuid();
begin
  insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change)
  values (v_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', p_email,
    crypt('Demo-pass-2026', gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}', jsonb_build_object('full_name', p_name), now(), now(),
    '', '', '', '');
  insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at,
    created_at, updated_at)
  values (gen_random_uuid(), v_id, v_id::text, 'email',
    jsonb_build_object('sub', v_id, 'email', p_email, 'email_verified', true), now(), now(), now());
  return v_id;
end $$;

create function pg_temp.member(p_institute uuid, p_user uuid, p_role text) returns void language plpgsql as $$
declare v_id uuid;
begin
  insert into institute_memberships (institute_id, user_id) values (p_institute, p_user) returning id into v_id;
  insert into membership_roles (institute_id, membership_id, role_key) values (p_institute, v_id, p_role);
end $$;

do $$
declare
  i uuid; other uuid; y uuid; c uuid; c2 uuid; m uuid; p uuid; e uuid; b uuid; b2 uuid;
  t uuid; t2 uuid; u uuid; s uuid; g uuid; r uuid;
  y0 int := extract(year from now() - interval '3 months')::int;
  names text[] := array['Aarav Demo', 'Diya Demo', 'Kabir Demo', 'Meera Demo', 'Rohan Demo', 'Sara Demo'];
  n int; bank uuid; q uuid; q2 uuid; o uuid; x uuid; a uuid;
begin
  perform pg_temp.person('admin@example.test', 'Asha Admin');
  i := app.bootstrap_institute('Demo Institute', 'demo', 'admin@example.test');
  update institute_settings set email = 'office@example.test', phone = '9000000000',
    accepts_join_requests = true where institute_id = i;
  perform pg_temp.person('other-admin@example.test', 'Omar Other');
  other := app.bootstrap_institute('Other Institute', 'other', 'other-admin@example.test');

  u := pg_temp.person('admissions@example.test', 'Anil Admissions');
  perform pg_temp.member(i, u, 'admission_staff');
  insert into staff_profiles (institute_id, user_id, employee_no, designation) values (i, u, 'E-002', 'Counsellor');
  u := pg_temp.person('accountant@example.test', 'Fatima Finance');
  perform pg_temp.member(i, u, 'accountant');
  insert into staff_profiles (institute_id, user_id, employee_no, designation) values (i, u, 'E-003', 'Accountant');
  u := pg_temp.person('teacher@example.test', 'Tara Teacher');
  perform pg_temp.member(i, u, 'teacher');
  insert into staff_profiles (institute_id, user_id, employee_no, designation)
    values (i, u, 'E-004', 'Maths teacher') returning id into t;
  u := pg_temp.person('teacher2@example.test', 'Tariq Teacher');
  perform pg_temp.member(i, u, 'teacher');
  insert into staff_profiles (institute_id, user_id, employee_no, designation)
    values (i, u, 'E-005', 'Physics teacher') returning id into t2;

  -- One branch has the commerce batch and a manager. The other batches have no branch.
  insert into branches (institute_id, code, name) values (i, 'CITY', 'City branch') returning id into r;
  u := pg_temp.person('manager@example.test', 'Bina Branch');
  perform pg_temp.member(i, u, 'branch_manager');
  insert into staff_profiles (institute_id, user_id, employee_no, designation, branch_id)
    values (i, u, 'E-006', 'Branch manager', r);
  u := pg_temp.person('reception@example.test', 'Ravi Reception');
  perform pg_temp.member(i, u, 'receptionist');
  insert into staff_profiles (institute_id, user_id, employee_no, designation) values (i, u, 'E-007', 'Front desk');
  u := pg_temp.person('librarian@example.test', 'Leela Library');
  perform pg_temp.member(i, u, 'librarian');
  insert into staff_profiles (institute_id, user_id, employee_no, designation) values (i, u, 'E-008', 'Librarian');

  insert into academic_years (institute_id, name, starts_on, ends_on, is_current)
    values (i, format('%s-%s', y0, right((y0 + 1)::text, 2)), make_date(y0, 4, 1), make_date(y0 + 1, 3, 31), true)
    returning id into y;
  insert into academic_terms (institute_id, academic_year_id, name, starts_on, ends_on) values
    (i, y, 'Term 1', make_date(y0, 4, 1), make_date(y0, 9, 30)),
    (i, y, 'Term 2', make_date(y0, 10, 1), make_date(y0 + 1, 3, 31));
  insert into courses (institute_id, code, name) values (i, 'SCI-11', 'Science 11') returning id into c;
  insert into courses (institute_id, code, name) values (i, 'COM-11', 'Commerce 11') returning id into c2;
  insert into subjects (institute_id, code, name) values (i, 'MAT', 'Mathematics') returning id into m;
  insert into subjects (institute_id, code, name) values (i, 'PHY', 'Physics') returning id into p;
  insert into subjects (institute_id, code, name) values (i, 'ENG', 'English') returning id into e;
  insert into course_subjects (institute_id, course_id, subject_id)
    values (i, c, m), (i, c, p), (i, c, e), (i, c2, m), (i, c2, e);
  insert into batches (institute_id, course_id, academic_year_id, name, capacity)
    values (i, c, y, 'A', 30) returning id into b;
  insert into batches (institute_id, course_id, academic_year_id, name, capacity)
    values (i, c2, y, 'A', 30) returning id into b2;
  update batches set branch_id = r where id = b2;
  insert into teacher_assignments (institute_id, staff_id, batch_id, subject_id, starts_on) values
    (i, t, b, m, make_date(y0, 4, 1)), (i, t, b2, m, make_date(y0, 4, 1)), (i, t2, b, p, make_date(y0, 4, 1));

  for n in 1 .. array_length(names, 1) loop
    insert into students (institute_id, admission_no, full_name, date_of_birth, phone, email)
      values (i, format('ADM/%s/%s', y0, lpad(app.next_number(i, 'admission', y0::text)::text, 5, '0')), names[n], make_date(y0 - 16, n, 10),
        '90000001' || lpad(n::text, 2, '0'), format('student%s@example.test', n)) returning id into s;
    insert into enrollments (institute_id, student_id, batch_id, enrolled_on)
      values (i, s, case when n <= 4 then b else b2 end, make_date(y0, 4, 5));
    insert into guardians (institute_id, full_name, phone, email)
      values (i, 'Parent of ' || split_part(names[n], ' ', 1), '90000002' || lpad(n::text, 2, '0'),
        format('parent%s@example.test', n)) returning id into g;
    insert into student_guardians (institute_id, student_id, guardian_id, relationship, is_primary)
      values (i, s, g, 'parent', true);
    if n <= 2 then
      u := pg_temp.person(format('student%s@example.test', n), names[n]);
      perform pg_temp.member(i, u, 'student');
      update students set user_id = u where id = s;
      u := pg_temp.person(format('parent%s@example.test', n), 'Parent of ' || split_part(names[n], ' ', 1));
      perform pg_temp.member(i, u, 'parent');
      update guardians set user_id = u where id = g;
    end if;
  end loop;

  -- An exam that is closed and waits for marking.
  insert into question_banks (institute_id, subject_id, name) values (i, m, 'Demo bank') returning id into bank;
  insert into questions (institute_id, bank_id, kind, prompt, topic, default_marks)
    values (i, bank, 'single', 'What is 7 times 8?', 'Arithmetic', 2) returning id into q;
  insert into question_options (institute_id, question_id, body, position)
    values (i, q, '54', 1), (i, q, '64', 3);
  insert into question_options (institute_id, question_id, body, position) values (i, q, '56', 2) returning id into o;
  insert into question_answer_keys (institute_id, question_id, correct_option_ids) values (i, q, array[o]);
  insert into questions (institute_id, bank_id, kind, prompt, topic, default_marks)
    values (i, bank, 'short', 'Explain what a prime number is.', 'Numbers', 3) returning id into q2;
  insert into question_answer_keys (institute_id, question_id, model_answer)
    values (i, q2, 'A whole number above 1 with no divisors except 1 and itself.');
  insert into exams (institute_id, subject_id, title, opens_at, closes_at, duration_minutes, pass_marks)
    values (i, m, 'Demo quiz', now() - interval '3 days', now() - interval '2 days', 30, 2) returning id into x;
  insert into exam_batches (institute_id, exam_id, batch_id) values (i, x, b);
  insert into exam_questions (institute_id, exam_id, question_id, position, marks) values (i, x, q, 1, 2), (i, x, q2, 2, 3);
  update exams set status = 'published' where id = x;
  insert into exam_attempts (institute_id, exam_id, enrollment_id, attempt_no, started_at, expires_at)
    select i, x, en.id, 1, now() - interval '3 days', now() - interval '3 days' + interval '30 minutes'
    from enrollments en join students st on st.id = en.student_id where st.full_name = 'Aarav Demo' returning id into a;
  insert into exam_answers (institute_id, attempt_id, exam_question_id, selected_option_ids, answer_text)
    select i, a, eq.id, case when eq.question_id = q then array[o] else '{}' end,
      case when eq.question_id = q2 then 'It has only two divisors.' end from exam_questions eq where eq.exam_id = x;
  perform app.close_attempt(a);
end $$;

-- These people know EduMame already.
update profiles set onboarded_at = now();
