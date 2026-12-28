-- A separate institute full of invented records, for trying every feature.
-- See README.md. Needs the psql variable "password". Runs in one transaction.
\set ON_ERROR_STOP on
begin;
set local search_path = public, extensions;
select set_config('test.password', :'password', true) is not null as ready;
select setseed(0.42);

do $$ begin
  if exists (select 1 from institutes where slug = 'edumame-test') then
    raise exception 'The test institute exists already. Run remove.sql first.';
  end if;
  if length(current_setting('test.password')) < 12 then
    raise exception 'Choose a password of at least 12 characters.';
  end if;
end $$;

create temp table person (key text primary key, id uuid, full_name text, email text) on commit drop;
create temp table kid (n int primary key, student uuid, enrollment uuid, batch text, ability numeric) on commit drop;
create temp table ref (key text primary key, id uuid) on commit drop;

create function pg_temp.r(p_key text) returns uuid language sql as $$ select id from ref where key = p_key $$;
create function pg_temp.p(p_key text) returns uuid language sql as $$ select id from person where key = p_key $$;
-- The functions of the app then run as this person.
create function pg_temp.act(p_key text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.p(p_key), 'role', 'authenticated')::text, true)
$$;
create function pg_temp.person(p_key text, p_name text) returns uuid language plpgsql as $$
declare v_id uuid := gen_random_uuid(); v_email text := p_key || '@edumame.test';
begin
  insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change)
  values (v_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', v_email,
    crypt(current_setting('test.password'), gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}', jsonb_build_object('full_name', p_name), now(), now(), '', '', '', '');
  insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), v_id, v_id::text, 'email',
    jsonb_build_object('sub', v_id, 'email', v_email, 'email_verified', true), now(), now(), now());
  insert into person values (p_key, v_id, p_name, v_email);
  return v_id;
end $$;
create function pg_temp.member(p_key text, p_role text) returns void language plpgsql as $$
declare v_id uuid;
begin
  insert into institute_memberships (institute_id, user_id) values (pg_temp.r('i'), pg_temp.p(p_key)) returning id into v_id;
  insert into membership_roles (institute_id, membership_id, role_key) values (pg_temp.r('i'), v_id, p_role);
end $$;

-- People, courses, batches and the timetable ---------------------------------
do $$
declare
  i uuid; y uuid; y_old uuid; v uuid; s record; b record; d int; p int; k int;
  today date := (now() at time zone 'Asia/Kolkata')::date;
  y0 int := extract(year from today - interval '3 months')::int;
  sci text[] := array['MAT', 'PHY', 'CHE', 'ENG'];
  subj text;
begin
  perform pg_temp.person('admin1', 'Anita Deshpande');
  i := app.bootstrap_institute('EduMame Test School', 'edumame-test', 'admin1@edumame.test');
  insert into ref values ('i', i);
  update institute_settings set email = 'office@edumame.test', phone = '+91 00000 00000', time_zone = 'Asia/Kolkata',
    currency = 'INR', address = '1 Sample Road, Test Nagar, Pune 000000', website = 'https://example.com' where institute_id = i;
  for s in select * from (values
    ('admin2', 'Vikram Rao', 'administrator', 'Vice principal'), ('admissions', 'Neha Kulkarni', 'admission_staff', 'Counsellor'),
    ('accountant', 'Farhan Shaikh', 'accountant', 'Accountant'), ('teacher1', 'Suresh Iyer', 'teacher', 'Mathematics teacher'),
    ('teacher2', 'Pooja Menon', 'teacher', 'Physics teacher'), ('teacher3', 'Rahul Bose', 'teacher', 'Chemistry teacher'),
    ('teacher4', 'Grace Fernandes', 'teacher', 'English teacher'), ('teacher5', 'Manoj Agarwal', 'teacher', 'Accounts teacher')
  ) x(key, name, role, job) loop
    perform pg_temp.person(s.key, s.name);
    perform pg_temp.member(s.key, s.role);
  end loop;
  insert into staff_profiles (institute_id, user_id, employee_no, designation, joined_on)
    select i, x.id, 'T-' || lpad((row_number() over (order by x.key))::text, 3, '0'),
      case x.key when 'admin1' then 'Principal' when 'admin2' then 'Vice principal' when 'admissions' then 'Counsellor'
        when 'accountant' then 'Accountant' when 'teacher1' then 'Mathematics teacher' when 'teacher2' then 'Physics teacher'
        when 'teacher3' then 'Chemistry teacher' when 'teacher4' then 'English teacher' else 'Accounts teacher' end,
      make_date(y0 - 3, 6, 1) from person x;
  insert into ref select 'staff:' || x.key, sp.id from staff_profiles sp join person x on x.id = sp.user_id;

  insert into academic_years (institute_id, name, starts_on, ends_on, is_current) values
    (i, format('%s-%s', y0 - 1, right(y0::text, 2)), make_date(y0 - 1, 4, 1), make_date(y0, 3, 31), false) returning id into y_old;
  insert into academic_years (institute_id, name, starts_on, ends_on, is_current) values
    (i, format('%s-%s', y0, right((y0 + 1)::text, 2)), make_date(y0, 4, 1), make_date(y0 + 1, 3, 31), true) returning id into y;
  insert into ref values ('year', y), ('year_old', y_old);
  insert into academic_terms (institute_id, academic_year_id, name, starts_on, ends_on) values
    (i, y, 'Term 1', make_date(y0, 4, 1), make_date(y0, 9, 30)), (i, y, 'Term 2', make_date(y0, 10, 1), make_date(y0 + 1, 3, 31));

  for s in select * from (values ('SCI11', 'Science 11'), ('SCI12', 'Science 12'), ('COM11', 'Commerce 11')) x(code, name) loop
    insert into courses (institute_id, code, name, description) values (i, s.code, s.name, 'Full-time course, ' || s.name) returning id into v;
    insert into ref values (s.code, v);
  end loop;
  for s in select * from (values ('MAT', 'Mathematics'), ('PHY', 'Physics'), ('CHE', 'Chemistry'), ('ENG', 'English'), ('ACC', 'Accounts')) x(code, name) loop
    insert into subjects (institute_id, code, name) values (i, s.code, s.name) returning id into v;
    insert into ref values (s.code, v);
  end loop;
  insert into course_subjects (institute_id, course_id, subject_id)
    select i, pg_temp.r(c), pg_temp.r(x) from unnest(array['SCI11', 'SCI12']) c, unnest(sci) x
    union all select i, pg_temp.r('COM11'), pg_temp.r(x) from unnest(array['MAT', 'ENG', 'ACC']) x;

  -- Commerce 11 A is exactly full, to see what happens then.
  for b in select * from (values ('11A', 'SCI11', 'A', 20, 0), ('11B', 'SCI11', 'B', 20, 1), ('12A', 'SCI12', 'A', 20, 2),
      ('C11', 'COM11', 'A', 10, 3)) x(key, course, name, capacity, k) loop
    insert into batches (institute_id, course_id, academic_year_id, name, capacity)
      values (i, pg_temp.r(b.course), y, b.name, b.capacity) returning id into v;
    insert into ref values (b.key, v);
    insert into teacher_assignments (institute_id, staff_id, batch_id, subject_id, starts_on)
      select i, pg_temp.r('staff:' || t), v, pg_temp.r(x), make_date(y0, 4, 1)
      from (values ('MAT', 'teacher1'), ('PHY', 'teacher2'), ('CHE', 'teacher3'), ('ENG', 'teacher4'), ('ACC', 'teacher5')) m(x, t)
      join course_subjects cs on cs.subject_id = pg_temp.r(m.x) and cs.course_id = pg_temp.r(b.course);
    insert into timetables (institute_id, batch_id, effective_from) values (i, v, today - 60) returning id into v;
    insert into ref values ('tt:' || b.key, v);
    for d in 1 .. 6 loop for p in 0 .. 3 loop
      subj := sci[(p + b.k + d) % 4 + 1];
      if b.key = 'C11' and subj in ('PHY', 'CHE') then subj := 'ACC'; end if;
      insert into timetable_entries (institute_id, timetable_id, weekday, starts_at, ends_at, subject_id, staff_id, room)
        values (i, v, d, (array['09:00', '10:00', '11:15', '12:15'])[p + 1]::time, (array['10:00', '11:00', '12:15', '13:15'])[p + 1]::time,
          pg_temp.r(subj), pg_temp.r('staff:teacher' || array_position(array['MAT', 'PHY', 'CHE', 'ENG', 'ACC'], subj)), 'Room ' || (b.k + 101));
    end loop; end loop;
    perform pg_temp.act('admin1');
    perform publish_timetable(v);
  end loop;
  insert into ref values ('draft_tt', copy_timetable(pg_temp.r('tt:11A'), today + 30));
  insert into batches (institute_id, course_id, academic_year_id, name, capacity, status)
    values (i, pg_temp.r('SCI11'), y_old, 'A', 20, 'completed') returning id into v;
  insert into ref values ('old', v);

  insert into academic_events (institute_id, title, description, kind, starts_on, ends_on, audience, published_at) values
    (i, 'Christmas', 'School is closed.', 'holiday', make_date(y0, 12, 25), make_date(y0, 12, 25), 'everyone', now()),
    (i, 'Republic Day', 'School is closed.', 'holiday', make_date(y0 + 1, 1, 26), make_date(y0 + 1, 1, 26), 'everyone', now()),
    (i, 'Unit tests', 'Written tests in every subject.', 'exam', today + 7, today + 12, 'everyone', now()),
    (i, 'Annual day', 'Families are welcome from 5 pm.', 'event', today + 20, today + 20, 'everyone', now()),
    (i, 'Parent meeting', 'Collect the report card.', 'event', today + 2, today + 2, 'everyone', now()),
    (i, 'Staff training', 'Only staff can see this event.', 'event', today + 4, today + 4, 'staff', now()),
    (i, 'Science trip (draft)', 'Not published yet.', 'event', today + 40, today + 41, 'everyone', null);
end $$;

-- 50 students of 10 parents, through enquiry, application and admission --------
do $$
declare
  i uuid := pg_temp.r('i'); y0 int := extract(year from (select starts_on from academic_years where id = pg_temp.r('year')))::int;
  today date := app.today(i);
  first text[] := array['Aarav','Aditi','Arjun','Ananya','Dev','Diya','Ishaan','Ira','Kabir','Kavya','Karan','Khushi','Laksh','Lavanya','Manav',
    'Meera','Nikhil','Nisha','Om','Pari','Pranav','Priya','Rehan','Riya','Rohan','Saanvi','Sahil','Sara','Samar','Sneha','Tanish','Tara','Uday',
    'Urvi','Varun','Vidya','Vihaan','Yash','Zara','Aryan','Avni','Dhruv','Esha','Gaurav','Isha','Jay','Mira','Neel','Rhea','Veer'];
  family text[] := array['Patil','Sharma','Nair','Khan','Reddy','Joshi','D''Souza','Gupta','Bhat','Chavan'];
  given text[] := array['Mahesh','Sunita','Lakshmi','Imran','Prakash','Swati','Maria','Rakesh','Shalini','Ganesh'];
  size int[] := array[1, 2, 3, 4, 5, 6, 7, 7, 7, 8];
  n int := 0; g int; c int; v_batch text; a uuid; q uuid; s uuid; v uuid; e record;
begin
  for g in 1 .. 10 loop for c in 1 .. size[g] loop
    n := n + 1;
    v_batch := case when n <= 15 then '11A' when n <= 27 then '11B' when n <= 40 then '12A' else 'C11' end;
    perform pg_temp.act('admissions');
    q := null;
    if n % 5 = 0 then
      insert into enquiries (institute_id, prospect_name, phone, email, course_id, source, status, owner_id, notes, created_by, created_at)
        values (i, first[n] || ' ' || family[g], '+91 00000 1' || lpad(g::text, 4, '0'), null,
          (select course_id from batches where id = pg_temp.r(v_batch)), 'referral', 'counselling', pg_temp.p('admissions'),
          'Visited the school with a parent.', pg_temp.p('admissions'), make_date(y0, 3, 10)) returning id into q;
    end if;
    insert into admission_applications (institute_id, enquiry_id, applicant_name, date_of_birth, gender, phone, email, address, guardian_name,
        guardian_phone, guardian_email, guardian_relationship, course_id, academic_year_id, status, created_by, created_at)
      select i, q, first[n] || ' ' || family[g], make_date(y0 - case when v_batch = '12A' then 17 else 16 end, 1 + n % 12, 1 + n % 28),
        (array['male', 'female'])[1 + (n - 1) % 2], '+91 00000 2' || lpad(n::text, 4, '0'), format('student%s@edumame.test', n),
        n || ' Sample Lane, Test Nagar', given[g] || ' ' || family[g], '+91 00000 1' || lpad(g::text, 4, '0'),
        format('parent%s@edumame.test', g), case when given[g] in ('Sunita', 'Lakshmi', 'Swati', 'Maria', 'Shalini') then 'mother' else 'father' end,
        b.course_id, b.academic_year_id, 'submitted', pg_temp.p('admissions'), make_date(y0, 3, 15) + n % 10
      from batches b where b.id = pg_temp.r(v_batch) returning id into a;
    perform move_application(a, 'under_review');
    perform pg_temp.act('admin1');
    perform decide_application(a, 'approved', 'Marks and documents are fine');
    s := convert_application(a, pg_temp.r(v_batch));
    select id into v from enrollments where student_id = s;
    update enrollments set enrolled_on = make_date(y0, 4, 5) where id = v;
    update enrollment_history set created_at = make_date(y0, 4, 5) where enrollment_id = v;
    insert into kid values (n, s, v, v_batch, case n % 10 when 0 then 0.35 when 1 then 0.95 else 0.55 + 0.04 * (n % 10) end);
    perform pg_temp.person('student' || n, first[n] || ' ' || family[g]);
    perform pg_temp.member('student' || n, 'student');
    update students set user_id = pg_temp.p('student' || n) where id = s;
    if v_batch = '12A' then
      insert into enrollments (institute_id, student_id, batch_id, status, enrolled_on, ended_on)
        values (i, s, pg_temp.r('old'), 'completed', make_date(y0 - 1, 4, 5), make_date(y0, 3, 31)) returning id into v;
      insert into enrollment_history (institute_id, enrollment_id, to_batch_id, to_status, reason, changed_by, created_at)
        values (i, v, pg_temp.r('old'), 'completed', 'Passed the year', pg_temp.p('admin1'), make_date(y0, 3, 31));
    end if;
  end loop;
    perform pg_temp.person('parent' || g, given[g] || ' ' || family[g]);
    perform pg_temp.member('parent' || g, 'parent');
    update guardians set user_id = pg_temp.p('parent' || g) where institute_id = i and full_name = given[g] || ' ' || family[g];
  end loop;
  -- One student who left another course before joining Commerce.
  insert into enrollments (institute_id, student_id, batch_id, status, enrolled_on, ended_on)
    select i, student, pg_temp.r('11B'), 'withdrawn', make_date(y0, 4, 2), make_date(y0, 4, 4) from kid where kid.n = 50 returning id into v;
  insert into enrollment_history (institute_id, enrollment_id, from_batch_id, to_batch_id, from_status, to_status, reason, changed_by, created_at)
    values (i, v, pg_temp.r('11B'), pg_temp.r('11B'), 'active', 'withdrawn', 'Changed to Commerce', pg_temp.p('admin1'), make_date(y0, 4, 4));

  -- Open admission work in every state.
  perform pg_temp.act('admissions');
  for e in select * from (values
      ('Aman Verma', 'walk_in', 'new', 0, null, null), ('Bela Das', 'website', 'new', 1, null, null), ('Chirag Jain', 'phone', 'new', 0, null, null),
      ('Deepa Pillai', 'social_media', 'contacted', 6, 'undecided', 0), ('Eshan Roy', 'event', 'contacted', 9, 'no_answer', -2),
      ('Fiza Ansari', 'referral', 'contacted', 4, 'interested', 3), ('Gita Rane', 'walk_in', 'counselling', 12, 'interested', 0),
      ('Harsh Malik', 'website', 'counselling', 15, 'interested', 5), ('Indu Shetty', 'phone', 'counselling', 20, 'undecided', -4),
      ('Jatin Sethi', 'other', 'lost', 30, 'not_interested', null), ('Kiran Lobo', 'website', 'lost', 45, 'no_answer', null)
    ) x(name, source, status, age, outcome, due) loop
    n := n + 1;
    insert into enquiries (institute_id, prospect_name, phone, email, course_id, source, status, owner_id, notes, created_by, created_at)
      values (i, e.name, '+91 00000 3' || lpad(n::text, 4, '0'), lower(split_part(e.name, ' ', 1)) || '@edumame.test',
        pg_temp.r((array['SCI11', 'COM11', 'SCI12'])[1 + n % 3]), e.source, e.status, pg_temp.p('admissions'), 'Asked about fees and timings.',
        pg_temp.p('admissions'), now() - e.age * interval '1 day') returning id into q;
    if e.outcome is not null then
      insert into enquiry_followups (institute_id, enquiry_id, channel, notes, outcome, next_follow_up_on, completed_at, created_by, created_at)
        values (i, q, (array['call', 'visit', 'email', 'message'])[1 + n % 4], 'Talked about the course and the fees.', e.outcome, today + e.due,
          null, pg_temp.p('admissions'), now() - (e.age - 1) * interval '1 day');
    end if;
  end loop;
  for e in select * from (values ('Leela Thomas', 'submitted'), ('Mohit Saxena', 'submitted'), ('Naina Kapoor', 'submitted'),
      ('Omkar Jadhav', 'under_review'), ('Parul Mishra', 'under_review'), ('Qasim Ali', 'approved'), ('Rupa Sen', 'approved'),
      ('Sameer Dutta', 'rejected'), ('Trisha Paul', 'withdrawn')) x(name, status) loop
    n := n + 1;
    perform pg_temp.act('admissions');
    insert into admission_applications (institute_id, applicant_name, date_of_birth, gender, phone, email, address, guardian_name, guardian_phone,
        guardian_relationship, course_id, academic_year_id, status, created_by, created_at)
      values (i, e.name, make_date(y0 - 16, 1 + n % 12, 5), 'undisclosed', '+91 00000 4' || lpad(n::text, 4, '0'),
        lower(split_part(e.name, ' ', 1)) || '@edumame.test', 'Test Nagar', 'Parent of ' || split_part(e.name, ' ', 1),
        '+91 00000 5' || lpad(n::text, 4, '0'), 'parent', pg_temp.r('SCI11'), pg_temp.r('year'), 'submitted', pg_temp.p('admissions'),
        now() - (n % 7) * interval '1 day') returning id into a;
    if e.status = 'withdrawn' then perform move_application(a, 'withdrawn');
    elsif e.status <> 'submitted' then
      perform move_application(a, 'under_review');
      if e.status <> 'under_review' then
        perform pg_temp.act('admin1');
        perform decide_application(a, e.status, case when e.status = 'rejected' then 'The marksheet is missing' end);
      end if;
    end if;
  end loop;
end $$;

-- Attendance of the last seven weeks. Today is left open, to try it. -----------
do $$
declare i uuid := pg_temp.r('i'); today date := app.today(pg_temp.r('i')); v record; n int := 0;
begin
  insert into attendance_sessions (institute_id, batch_id, subject_id, timetable_entry_id, held_on, status, taken_by, submitted_at, created_at)
    select i, t.batch_id, e.subject_id, e.id, d::date, 'submitted', sp.user_id,
      (d::date + e.ends_at) at time zone 'Asia/Kolkata', (d::date + e.starts_at) at time zone 'Asia/Kolkata'
    from generate_series(today - 49, today - 1, interval '1 day') d
    join timetable_entries e on e.institute_id = i and e.weekday = extract(isodow from d)
    join timetables t on t.id = e.timetable_id and t.status = 'published'
    join staff_profiles sp on sp.id = e.staff_id
    where not app.is_holiday(i, d::date);
  insert into attendance_records (institute_id, session_id, enrollment_id, status, remarks, created_at)
    select i, x.id, x.enrollment, case when x.n = 1 or x.luck < 0.86 then 'present' when x.n % 10 = 0 and x.luck < 1.35 then 'absent'
        when x.luck < 0.91 then 'late' when x.luck < 0.97 then 'absent' when x.luck < 1 then 'excused' else 'present' end,
      case when x.luck >= 0.97 and x.luck < 1 and x.n % 10 <> 0 then 'Doctor''s note' end, x.submitted_at
    from (select s.id, s.submitted_at, k.enrollment, k.n, random() + case when k.n % 10 = 0 then 0.35 else 0 end as luck
      from attendance_sessions s join kid k on pg_temp.r(k.batch) = s.batch_id where s.institute_id = i) x;
  -- Three corrections by an administrator.
  perform pg_temp.act('admin1');
  for v in select s.*, r.enrollment_id from attendance_sessions s join attendance_records r on r.session_id = s.id
      where s.institute_id = i and r.status = 'absent' order by s.held_on desc, r.id limit 3 loop
    perform save_attendance(v.batch_id, v.subject_id, v.held_on,
      jsonb_build_array(jsonb_build_object('enrollment_id', v.enrollment_id, 'status', 'late')), v.timetable_entry_id, true, 'Came in after the roll call');
  end loop;
end $$;

-- Fees: every kind of payment, plus discounts, a void and a cancelled invoice ----
do $$
declare
  i uuid := pg_temp.r('i'); today date := app.today(pg_temp.r('i')); f uuid; v record; c text; a uuid; n int := 0; v_fee numeric; v_id uuid;
  methods text[] := array['cash', 'upi', 'card', 'bank_transfer', 'cheque'];
begin
  foreach c in array array['SCI11', 'SCI12', 'COM11'] loop
    v_fee := case c when 'SCI12' then 60000 when 'SCI11' then 54000 else 45000 end;
    insert into fee_structures (institute_id, name, course_id, academic_year_id, status)
      values (i, 'Annual fee', pg_temp.r(c), pg_temp.r('year'), 'draft') returning id into f;
    insert into fee_structure_items (institute_id, fee_structure_id, name, amount) values
      (i, f, 'Tuition', v_fee - 9000), (i, f, 'Laboratory and library', 6000), (i, f, 'Activities', 3000);
    insert into fee_structure_terms (institute_id, fee_structure_id, due_on, amount) values
      (i, f, today - 150, v_fee / 3), (i, f, today - 6, v_fee / 3), (i, f, today + 60, v_fee / 3);
    insert into ref values ('fee:' || c, f);
    perform pg_temp.act('accountant');
    perform set_fee_structure_status(f, 'active');
  end loop;
  insert into fee_structures (institute_id, name, course_id, academic_year_id, status)
    values (i, 'Hostel fee (draft)', pg_temp.r('SCI11'), pg_temp.r('year'), 'draft') returning id into f;
  insert into fee_structure_items (institute_id, fee_structure_id, name, amount) values (i, f, 'Room and meals', 30000);
  insert into fee_structure_terms (institute_id, fee_structure_id, due_on, amount) values (i, f, today + 30, 30000);

  perform pg_temp.act('accountant');
  perform issue_batch_invoices(pg_temp.r('fee:SCI11'), pg_temp.r('11A'));
  perform issue_batch_invoices(pg_temp.r('fee:SCI11'), pg_temp.r('11B'));
  perform issue_batch_invoices(pg_temp.r('fee:SCI12'), pg_temp.r('12A'));
  perform issue_batch_invoices(pg_temp.r('fee:COM11'), pg_temp.r('C11'));
  -- One invoice was cancelled and issued again.
  select x.id, x.enrollment_id, x.fee_structure_id into v from student_invoices x join kid k on k.enrollment = x.enrollment_id where k.n = 14;
  perform cancel_invoice(v.id, 'Issued with the wrong address');
  perform issue_invoice(v.enrollment_id, v.fee_structure_id);
  update student_invoices set issued_on = today - 160, created_at = now() - interval '160 days' where institute_id = i;

  for v in select x.id, x.total_amount, k.n from student_invoices x join kid k on k.enrollment = x.enrollment_id
      where x.institute_id = i and x.status = 'issued' order by k.n loop
    -- 1: all paid, 2: two of three, 3: only the first, 4: a part of the first, 0: nothing.
    if v.n % 5 in (1, 2, 3) then
      perform record_payment(v.id, v.total_amount / 3, methods[1 + v.n % 5], case when v.n % 5 <> 0 then 'TEST-A' || v.n end, today - 150 - v.n % 5, gen_random_uuid());
    end if;
    if v.n % 5 in (1, 2) then
      perform record_payment(v.id, v.total_amount / 3, methods[1 + (v.n / 5) % 5], 'TEST-B' || v.n, today - v.n, gen_random_uuid());
    end if;
    if v.n % 5 = 1 then
      perform record_payment(v.id, v.total_amount / 3, 'upi', 'TEST-C' || v.n, today - v.n % 4, gen_random_uuid());
    elsif v.n % 5 = 4 then
      perform record_payment(v.id, 5000.50, 'cash', null, today - v.n, gen_random_uuid());
    end if;
  end loop;

  -- A payment that bounced.
  select x.id into v_id from student_invoices x join kid k on k.enrollment = x.enrollment_id where k.n = 5 and x.status = 'issued';
  perform record_payment(v_id, 10000, 'cheque', 'TEST-BOUNCED', today - 20, gen_random_uuid());
  perform pg_temp.act('admin1');
  perform void_payment((select id from payments where invoice_id = v_id), 'The cheque bounced');

  for v in select * from (values (3, 'scholarship', 8000, 'approved', 'Sports scholarship'), (8, 'discount', 2500, 'approved', 'Second child of the family'),
      (10, 'discount', 5000, 'pending', 'The family asked for help'), (13, 'correction', 1000, 'pending', 'Library fee was charged twice'),
      (15, 'discount', 20000, 'rejected', 'The family asked for help')) x(n, kind, amount, decision, reason) loop
    perform pg_temp.act('accountant');
    a := request_adjustment((select x.id from student_invoices x join kid k on k.enrollment = x.enrollment_id where k.n = v.n and x.status = 'issued'),
      v.kind, v.amount, v.reason);
    if v.decision <> 'pending' then
      perform pg_temp.act('admin1');
      perform decide_adjustment(a, v.decision, case when v.decision = 'rejected' then 'More than the rules allow' end);
    end if;
  end loop;
end $$;

-- Lessons and assignments ------------------------------------------------------
do $$
declare
  i uuid := pg_temp.r('i'); cs record; b record; m uuid; l uuid; a uuid; k int; j int; v_teacher uuid; v uuid;
  topics jsonb := '{"MAT": ["Sets and functions", "Trigonometry"], "PHY": ["Motion", "Work and energy"], "CHE": ["Atoms and molecules", "Chemical bonds"],
    "ENG": ["Reading skills", "Letter writing"], "ACC": ["Basics of accounting", "Journal and ledger"]}';
  wiki jsonb := '{"MAT": ["Set_(mathematics)", "Trigonometry"], "PHY": ["Motion", "Work_(physics)"], "CHE": ["Atom", "Chemical_bond"],
    "ENG": ["Reading", "Letter_(message)"], "ACC": ["Accounting", "General_ledger"]}';
begin
  for cs in select c.course_id, c.subject_id, s.code, s.name, co.code as course from course_subjects c join subjects s on s.id = c.subject_id
      join courses co on co.id = c.course_id where c.institute_id = i order by co.code, s.code loop
    v_teacher := pg_temp.p('teacher' || array_position(array['MAT', 'PHY', 'CHE', 'ENG', 'ACC'], cs.code));
    perform set_config('request.jwt.claims', jsonb_build_object('sub', v_teacher, 'role', 'authenticated')::text, true);
    for k in 1 .. 2 loop
      insert into learning_modules (institute_id, course_id, subject_id, title, position, created_by, created_at)
        values (i, cs.course_id, cs.subject_id, topics -> cs.code ->> (k - 1), k, v_teacher, now() - interval '50 days') returning id into m;
      insert into module_batches (institute_id, module_id, batch_id, published_at)
        select i, m, x.id, now() - interval '48 days' from batches x where x.course_id = cs.course_id and x.academic_year_id = pg_temp.r('year');
      for j in 1 .. 4 loop
        insert into lessons (institute_id, module_id, title, body, position, status) values (i, m,
          (array['Introduction', 'Main ideas', 'Worked examples', 'Extra practice (draft)'])[j] || ': ' || (topics -> cs.code ->> (k - 1)),
          format(E'This is a test lesson about %s.\n\n1. Read this page.\n2. Open the link or the video.\n3. Mark the lesson as done.\n\nAsk your %s teacher if something is unclear.',
            lower(topics -> cs.code ->> (k - 1)), cs.name), j, case when j = 4 then 'draft' else 'published' end) returning id into l;
        insert into ref values (format('lesson:%s:%s:%s:%s', cs.course, cs.code, k, j), l);
        if j = 1 then
          insert into learning_resources (institute_id, lesson_id, kind, title, url)
            values (i, l, 'link', 'Read more on Wikipedia', 'https://en.wikipedia.org/wiki/' || (wiki -> cs.code ->> (k - 1)));
        elsif j = 2 then
          insert into learning_resources (institute_id, lesson_id, kind, title, url)
            values (i, l, 'video', 'Sample video', 'https://www.youtube.com/watch?v=aqz-KE-bpKQ');
        end if;
      end loop;
    end loop;

    for b in select x.id, r.key from batches x join ref r on r.id = x.id where x.course_id = cs.course_id and x.academic_year_id = pg_temp.r('year') loop
      -- Marked, waiting for marks, due soon, open for late work, and a draft.
      for k in 1 .. 5 loop
        insert into assignments (institute_id, batch_id, subject_id, title, instructions, due_at, max_marks, allow_late, published_at, created_by, created_at)
          values (i, b.id, cs.subject_id, cs.name || (array[' worksheet 1', ' worksheet 2', ' project', ' reading task', ' revision (draft)'])[k],
            'Answer every question in your own words. You can type the answer or attach a file.',
            date_trunc('day', now()) + (array[-20, -4, 12, -2, 25])[k] * interval '1 day' + interval '12 hours',
            (array[20, 10, 50, 10, 20])[k], k in (3, 4), case when k < 5 then now() - (array[30, 14, 3, 9])[k] * interval '1 day' end, v_teacher,
            now() - interval '30 days') returning id into a;
        if k in (1, 2) or k = 4 then
          insert into assignment_submissions (institute_id, assignment_id, enrollment_id, attempt_no, body, submitted_at, is_late)
            select i, a, kid.enrollment, 1, format('My answers for %s.' || E'\n1. The first answer.\n2. The second answer.', cs.name),
              now() - (array[21, 5, 0, 1])[k] * interval '1 day' - random() * interval '10 hours', k = 4
            from kid where pg_temp.r(kid.batch) = b.id and (kid.n = 1 or random() < case when k = 4 then 0.3 else kid.ability + 0.15 end);
        end if;
        if k = 1 then
          insert into assignment_evaluations (institute_id, submission_id, marks, feedback, evaluated_by, published_at, created_at)
            select i, s.id, round((20 * least(1, kid.ability - 0.1 + random() * 0.2))::numeric * 2) / 2,
              case when kid.ability > 0.8 then 'Very good work.' when kid.ability > 0.5 then 'Good. Show each step.' else 'Please come to the extra class.' end,
              v_teacher, now() - interval '15 days', now() - interval '15 days'
            from assignment_submissions s join kid on kid.enrollment = s.enrollment_id where s.assignment_id = a;
        elsif k = 2 then
          -- A second version, and marks that are saved but not published.
          insert into assignment_submissions (institute_id, assignment_id, enrollment_id, attempt_no, body, submitted_at, is_late)
            select i, a, s.enrollment_id, 2, 'I corrected my second answer.', s.submitted_at + interval '3 hours', false
            from assignment_submissions s join kid on kid.enrollment = s.enrollment_id where s.assignment_id = a and kid.n % 10 = 2;
          insert into assignment_evaluations (institute_id, submission_id, marks, feedback, evaluated_by)
            select i, s.id, 7, 'Not published yet.', v_teacher from assignment_submissions s join kid on kid.enrollment = s.enrollment_id
            where s.assignment_id = a and kid.n % 10 = 3;
        end if;
      end loop;
    end loop;
  end loop;
  insert into learning_progress (institute_id, lesson_id, enrollment_id, completed_at)
    select i, l.id, k.enrollment, now() - (1 + random() * 40) * interval '1 day'
    from lessons l join module_batches mb on mb.module_id = l.module_id join kid k on pg_temp.r(k.batch) = mb.batch_id
    where l.institute_id = i and l.status = 'published' and (k.n = 1 or random() < k.ability * 0.8);
end $$;

-- Exams: results out, waiting for marks, open now, planned, draft and cancelled ----
create function pg_temp.exam(p_subject text, p_title text, p_opens timestamptz, p_closes timestamptz, p_minutes int, p_attempts int)
returns uuid language plpgsql as $$
declare x uuid; i uuid := pg_temp.r('i');
begin
  insert into exams (institute_id, subject_id, title, instructions, opens_at, closes_at, duration_minutes, max_attempts, pass_marks, created_by)
    values (i, pg_temp.r(p_subject), p_title, 'Answer every question. A wrong answer in question 1 costs half a mark.', p_opens, p_closes, p_minutes,
      p_attempts, 6, auth.uid()) returning id into x;
  insert into exam_batches (institute_id, exam_id, batch_id)
    select i, x, b.id from batches b join course_subjects cs on cs.course_id = b.course_id and cs.subject_id = pg_temp.r(p_subject)
    where b.academic_year_id = pg_temp.r('year');
  insert into exam_questions (institute_id, exam_id, question_id, position, marks, negative_marks)
    select i, x, q.id, row_number() over (order by q.default_marks, q.topic, q.id), q.default_marks,
      case when row_number() over (order by q.default_marks, q.topic, q.id) = 1 then 0.5 else 0 end
    from questions q join question_banks b on b.id = q.bank_id where b.subject_id = pg_temp.r(p_subject) and b.institute_id = i;
  return x;
end $$;
do $$
declare
  i uuid := pg_temp.r('i'); s record; q jsonb; bank uuid; x uuid; e record; a uuid; k int; v_name text;
  t constant boolean := true;
  papers jsonb := '{
  "MAT": [["single","What is 7 times 8?",1,["54","*56","64","58"],null],["single","What is the sine of 90 degrees?",1,["0","*1","0.5"],null],
    ["multiple","Which numbers are prime?",2,["*2","9","*11","15"],null],["true_false","The empty set is a subset of every set.",1,["*T"],null],
    ["short","Solve x + 5 = 12.",2,[],"x = 7"],["long","Explain how you find the area of a triangle, with one example.",5,[],"Half of base times height, with a worked example."]],
  "PHY": [["single","What is the unit of force?",1,["Joule","*Newton","Watt"],null],["single","What does a speedometer show?",1,["*Speed","Distance","Force"],null],
    ["multiple","Which are vectors?",2,["*Velocity","Mass","*Force","Time"],null],["true_false","Energy can be created from nothing.",1,["F"],null],
    ["short","What is acceleration?",2,[],"The change of velocity per unit of time."],["long","Describe the law of conservation of energy with an example.",5,[],"Energy changes form, but the total stays the same."]],
  "CHE": [["single","What is the symbol of sodium?",1,["So","*Na","S"],null],["single","What is the pH of pure water?",1,["1","*7","14"],null],
    ["multiple","Which are noble gases?",2,["*Helium","Oxygen","*Neon","Nitrogen"],null],["true_false","An electron has a negative charge.",1,["*T"],null],
    ["short","What is a molecule?",2,[],"Two or more atoms held together by bonds."],["long","Compare ionic and covalent bonds.",5,[],"Ionic bonds transfer electrons. Covalent bonds share them."]],
  "ENG": [["single","Choose the correct word: She ___ to school every day.",1,["go","*goes","going"],null],["single","What is the opposite of ancient?",1,["old","*modern","large"],null],
    ["multiple","Which words are adjectives?",2,["*happy","run","*blue","quickly"],null],["true_false","A noun names a person, place or thing.",1,["*T"],null],
    ["short","Write one sentence in the past tense.",2,[],"Any correct sentence in the past tense."],["long","Write a short letter to your principal to ask for a day off.",5,[],"Greeting, reason, date and closing."]],
  "ACC": [["single","What are goods bought on credit from a person called?",1,["*Credit purchase","Cash sale","Loan"],null],["single","Where are transactions written first?",1,["Ledger","*Journal","Trial balance"],null],
    ["multiple","Which are assets?",2,["*Cash","Loan taken","*Furniture","Rent paid"],null],["true_false","Every debit has an equal credit.",1,["*T"],null],
    ["short","What is capital?",2,[],"The money the owner puts into the business."],["long","Explain the three golden rules of accounting.",5,[],"Personal, real and nominal accounts with their rules."]]}';
begin
  for s in select key as code, id, 'teacher' || array_position(array['MAT', 'PHY', 'CHE', 'ENG', 'ACC'], key) as teacher
      from ref where key in ('MAT', 'PHY', 'CHE', 'ENG', 'ACC') order by 3 loop
    perform pg_temp.act(s.teacher);
    select name into v_name from subjects where id = s.id;
    insert into question_banks (institute_id, subject_id, name, created_by) values (i, s.id, v_name || ' question bank', auth.uid()) returning id into bank;
    for q in select * from jsonb_array_elements(papers -> s.code) loop
      perform save_question(bank, null, q ->> 0, q ->> 1, (array['Basics', 'Practice'])[1 + (q ->> 2)::int % 2], (q ->> 2)::numeric,
        (select coalesce(jsonb_agg(jsonb_build_object('body', ltrim(o, '*'), 'is_correct', o like '*%') order by n), '[]')
          from jsonb_array_elements_text(q -> 3) with ordinality z(o, n)), q ->> 4, case when q ->> 0 = 'single' then 'See lesson 1.' end);
    end loop;

    for k in 1 .. 2 loop
      x := pg_temp.exam(s.code, v_name || ' unit test ' || k, now() - (array[32, 6])[k] * interval '1 day',
        now() - (array[30, 3])[k] * interval '1 day', 45, 1);
      update exams set status = 'published' where id = x;
      for e in select kid.* from kid join exam_batches eb on eb.exam_id = x and eb.batch_id = pg_temp.r(kid.batch) where kid.n = 1 or random() < 0.92 loop
        insert into exam_attempts (institute_id, exam_id, enrollment_id, attempt_no, started_at, expires_at)
          select i, x, e.enrollment, 1, z, z + interval '45 minutes' from (select now() - (array[31, 5])[k] * interval '1 day' - random() * interval '12 hours') y(z)
          returning id into a;
        insert into exam_answers (institute_id, attempt_id, exam_question_id, selected_option_ids, answer_text, saved_at)
          select i, a, eq.id, case when qu.kind in ('short', 'long') then '{}'::uuid[] when random() < e.ability then ak.correct_option_ids
              else array[(select o.id from question_options o where o.question_id = qu.id and o.id <> all (ak.correct_option_ids) order by o.position limit 1)] end,
            case when qu.kind in ('short', 'long') and random() < 0.95 then coalesce(case when random() < e.ability then ak.model_answer end, 'I am not sure about this one.') end,
            now() - (array[31, 5])[k] * interval '1 day'
          from exam_questions eq join questions qu on qu.id = eq.question_id join question_answer_keys ak on ak.question_id = qu.id where eq.exam_id = x;
        perform app.close_attempt(a);
        -- Unit test 2 is marked for every third student only.
        if k = 1 or e.n % 3 = 0 then
          perform evaluate_answer(n.id, case when n.answer_text like 'I am not%' then 0.5 else eq.marks - 0.5 end,
              case when n.answer_text like 'I am not%' then 'Read lesson 2 again.' else 'Well explained.' end)
            from exam_answers n join exam_questions eq on eq.id = n.exam_question_id
            where n.attempt_id = a and not exists (select 1 from exam_evaluations z where z.answer_id = n.id);
        end if;
      end loop;
      if k = 1 then
        perform publish_results(x);
        update exams set results_published_at = now() - interval '25 days' where id = x;
        update exam_results set published_at = now() - interval '25 days' where exam_id = x;
      end if;
    end loop;
    perform publish_exam(pg_temp.exam(s.code, v_name || ' practice exam', now() - interval '1 day', now() + interval '60 days', 30, 5));
    perform publish_exam(pg_temp.exam(s.code, v_name || ' final exam', now() + interval '20 days', now() + interval '21 days', 90, 1));
    perform pg_temp.exam(s.code, v_name || ' surprise test (draft)', now() + interval '30 days', now() + interval '31 days', 20, 1);
  end loop;
  perform pg_temp.act('teacher1');
  x := pg_temp.exam('MAT', 'Mathematics quiz (cancelled)', now() + interval '3 days', now() + interval '4 days', 20, 1);
  perform publish_exam(x);
  perform cancel_exam(x);
end $$;

-- Notices, and notifications with believable dates -------------------------------
do $$
declare i uuid := pg_temp.r('i'); v uuid; today date := app.today(pg_temp.r('i'));
begin
  perform pg_temp.act('admin1');
  perform publish_announcement(i, 'Welcome to the test school', 'Everything here is invented. Change what you like.', '{}', '{}', null);
  perform publish_announcement(i, 'Fees for term 2', 'The second installment is due. Please pay at the office.', '{parent}', '{}', today + 30);
  perform publish_announcement(i, 'Staff meeting on Friday', 'We meet at 2 pm in the library.', '{teacher,administrator,admission_staff,accountant}', '{}', today + 10);
  perform publish_announcement(i, 'Bring your ID card', 'Students need the card for the final exams.', '{student}', '{}', null);
  v := publish_announcement(i, 'Old notice', 'This notice has expired, so nobody sees it in the app.', '{}', '{}', null);
  update announcements set expires_on = today - 5, created_at = now() - interval '20 days' where id = v;
  v := publish_announcement(i, 'Withdrawn notice', 'This was published by mistake.', '{}', '{}', null);
  perform withdraw_announcement(v);
  perform pg_temp.act('teacher1');
  perform publish_announcement(i, 'Extra class for 11 A', 'Mathematics on Saturday at 2 pm.', '{student,parent}', array[pg_temp.r('11A')], today + 7);

  update notifications n set created_at = x.at from (
    select 'absence:' || r.id as key, s.submitted_at as at from attendance_records r join attendance_sessions s on s.id = r.session_id where s.institute_id = i
    union all select 'assignment:' || id, published_at from assignments where institute_id = i
    union all select 'marks:' || id, published_at from assignment_evaluations where institute_id = i
    union all select 'invoice:' || id, issued_on from student_invoices where institute_id = i
    union all select 'exam:' || id, least(opens_at - interval '2 days', now()) from exams where institute_id = i
    union all select 'result:' || id, published_at from exam_results where institute_id = i) x
    where n.institute_id = i and n.dedupe_key = x.key;
  update notifications set read_at = created_at + interval '2 hours' where institute_id = i and created_at < now() - interval '4 days';
  insert into notification_preferences (user_id, kind, is_enabled) values (pg_temp.p('parent10'), 'announcement', false);
end $$;

\pset footer off
select r.role_key as role, count(*) from membership_roles r where r.institute_id = pg_temp.r('i') group by 1 order by 1;
commit;
