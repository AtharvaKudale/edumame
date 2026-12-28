-- Enquiries, applications, students, guardians, enrollments and documents.

create table public.number_sequences (
  institute_id uuid not null references public.institutes (id) on delete restrict,
  kind text not null,
  period text not null,
  next_value bigint not null default 1,
  primary key (institute_id, kind, period)
);

-- The row lock lasts until commit, so numbers have no gaps and no duplicates.
create function app.next_number(p_institute uuid, p_kind text, p_period text)
returns bigint language sql security definer set search_path = '' as $$
  insert into public.number_sequences as n (institute_id, kind, period, next_value)
  values (p_institute, p_kind, p_period, 2)
  on conflict (institute_id, kind, period) do update set next_value = n.next_value + 1
  returning next_value - 1
$$;

create function app.phone_key(p_phone text) returns text language sql immutable set search_path = '' as $$
  select nullif(right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10), '')
$$;
create function app.name_key(p_name text) returns text language sql immutable set search_path = '' as $$
  select lower(regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g'))
$$;

create table public.enquiries (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null references public.institutes (id) on delete restrict,
  prospect_name text not null check (length(trim(prospect_name)) between 1 and 150),
  phone text not null check (app.phone_key(phone) is not null),
  email text,
  course_id uuid,
  source text not null default 'walk_in'
    check (source in ('walk_in', 'phone', 'website', 'referral', 'social_media', 'event', 'other')),
  status text not null default 'new'
    check (status in ('new', 'contacted', 'counselling', 'applied', 'admitted', 'lost')),
  owner_id uuid,
  notes text,
  created_by uuid default auth.uid() references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (institute_id, id),
  foreign key (institute_id, course_id) references public.courses (institute_id, id),
  foreign key (institute_id, owner_id) references public.institute_memberships (institute_id, user_id)
);
create index on public.enquiries (institute_id, status, created_at desc);
create index on public.enquiries (institute_id, app.phone_key(phone));

create table public.enquiry_followups (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  enquiry_id uuid not null,
  channel text not null default 'call' check (channel in ('call', 'visit', 'email', 'message', 'other')),
  notes text not null check (length(trim(notes)) between 1 and 2000),
  outcome text check (outcome in ('interested', 'undecided', 'no_answer', 'not_interested')),
  next_follow_up_on date,
  completed_at timestamptz,
  created_by uuid default auth.uid() references public.profiles (id),
  created_at timestamptz not null default now(),
  foreign key (institute_id, enquiry_id) references public.enquiries (institute_id, id)
);
create index on public.enquiry_followups (institute_id, enquiry_id);
create index on public.enquiry_followups (institute_id, next_follow_up_on) where completed_at is null;

create table public.students (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null references public.institutes (id) on delete restrict,
  admission_no text not null,
  user_id uuid,
  full_name text not null check (length(trim(full_name)) between 1 and 150),
  date_of_birth date not null check (date_of_birth > '1900-01-01'),
  gender text check (gender in ('female', 'male', 'other', 'undisclosed')),
  phone text,
  email text,
  address text,
  status text not null default 'active' check (status in ('active', 'alumni', 'withdrawn')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (institute_id, id),
  unique (institute_id, admission_no),
  unique (institute_id, user_id),
  foreign key (institute_id, user_id) references public.institute_memberships (institute_id, user_id)
);
create index on public.students (institute_id, app.name_key(full_name), date_of_birth);
create index on public.students (user_id);

create table public.admission_applications (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null references public.institutes (id) on delete restrict,
  application_no text not null default '',
  enquiry_id uuid,
  applicant_name text not null check (length(trim(applicant_name)) between 1 and 150),
  date_of_birth date not null check (date_of_birth > '1900-01-01'),
  gender text check (gender in ('female', 'male', 'other', 'undisclosed')),
  phone text,
  email text,
  address text,
  guardian_name text not null check (length(trim(guardian_name)) between 1 and 150),
  guardian_phone text not null check (app.phone_key(guardian_phone) is not null),
  guardian_email text,
  guardian_relationship text not null default 'parent'
    check (guardian_relationship in ('mother', 'father', 'parent', 'guardian', 'other')),
  course_id uuid not null,
  academic_year_id uuid not null,
  status text not null default 'submitted'
    check (status in ('submitted', 'under_review', 'approved', 'rejected', 'withdrawn', 'converted')),
  review_notes text,
  decision_reason text,
  decided_by uuid references public.profiles (id),
  decided_at timestamptz,
  converted_student_id uuid,
  created_by uuid default auth.uid() references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (institute_id, id),
  unique (institute_id, application_no),
  foreign key (institute_id, enquiry_id) references public.enquiries (institute_id, id),
  foreign key (institute_id, course_id) references public.courses (institute_id, id),
  foreign key (institute_id, academic_year_id) references public.academic_years (institute_id, id),
  foreign key (institute_id, converted_student_id) references public.students (institute_id, id),
  check ((status = 'converted') = (converted_student_id is not null))
);
create unique index applications_one_open_per_enquiry on public.admission_applications (enquiry_id)
  where status not in ('rejected', 'withdrawn');
create index on public.admission_applications (institute_id, status, created_at desc);

create table public.guardians (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null references public.institutes (id) on delete restrict,
  user_id uuid,
  full_name text not null check (length(trim(full_name)) between 1 and 150),
  phone text not null,
  email text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (institute_id, id),
  unique (institute_id, user_id),
  foreign key (institute_id, user_id) references public.institute_memberships (institute_id, user_id)
);
create index on public.guardians (institute_id, app.phone_key(phone));
create index on public.guardians (user_id);

create table public.student_guardians (
  institute_id uuid not null,
  student_id uuid not null,
  guardian_id uuid not null,
  relationship text not null default 'parent'
    check (relationship in ('mother', 'father', 'parent', 'guardian', 'other')),
  is_primary boolean not null default false,
  has_portal_access boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (student_id, guardian_id),
  foreign key (institute_id, student_id) references public.students (institute_id, id),
  foreign key (institute_id, guardian_id) references public.guardians (institute_id, id)
);
create index on public.student_guardians (institute_id, guardian_id);
create unique index student_guardians_one_primary on public.student_guardians (student_id) where is_primary;

create table public.enrollments (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  student_id uuid not null,
  batch_id uuid not null,
  status text not null default 'active' check (status in ('active', 'completed', 'withdrawn')),
  enrolled_on date not null default current_date,
  ended_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (institute_id, id),
  foreign key (institute_id, student_id) references public.students (institute_id, id),
  foreign key (institute_id, batch_id) references public.batches (institute_id, id),
  check ((status = 'active') = (ended_on is null))
);
create unique index enrollments_one_active on public.enrollments (student_id, batch_id) where status = 'active';
create index on public.enrollments (institute_id, batch_id, status);

create table public.enrollment_history (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  enrollment_id uuid not null,
  from_batch_id uuid references public.batches (id),
  to_batch_id uuid not null references public.batches (id),
  from_status text,
  to_status text not null,
  reason text not null,
  changed_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  foreign key (institute_id, enrollment_id) references public.enrollments (institute_id, id)
);
create index on public.enrollment_history (institute_id, enrollment_id);

create table public.student_documents (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  student_id uuid not null,
  kind text not null check (kind in ('photo', 'identity', 'birth_certificate', 'marksheet', 'transfer_certificate', 'other')),
  title text not null check (length(trim(title)) between 1 and 150),
  storage_path text not null unique,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0),
  verified_by uuid references public.profiles (id),
  verified_at timestamptz,
  archived_at timestamptz,
  uploaded_by uuid default auth.uid() references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (institute_id, student_id) references public.students (institute_id, id),
  check (storage_path like institute_id::text || '/' || student_id::text || '/%')
);
create index on public.student_documents (institute_id, student_id);

-- ---------------------------------------------------------------------------
-- The "own", "linked" and "assigned" scopes
-- ---------------------------------------------------------------------------

-- Students the caller is, or is the guardian of.
create function app.family_students(p_permission text)
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct x.id), '{}') from (
    select s.id from public.students s
    where s.user_id = (select auth.uid()) and s.institute_id = any ((select app.granted(p_permission, 'own'))::uuid[])
    union all
    select sg.student_id from public.guardians g
    join public.student_guardians sg on sg.guardian_id = g.id and sg.has_portal_access
    where g.user_id = (select auth.uid()) and g.institute_id = any ((select app.granted(p_permission, 'linked'))::uuid[])
  ) x
$$;

create or replace function app.scope_batches(p_permission text)
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct x.batch_id), '{}') from (
    select t.batch_id from app.teaching() t
    where t.institute_id = any ((select app.granted(p_permission, 'assigned'))::uuid[])
    union all
    select e.batch_id from public.enrollments e
    where e.student_id = any ((select app.family_students(p_permission))::uuid[]) and e.status <> 'withdrawn'
  ) x
$$;

create function app.scope_enrollments(p_permission text)
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct e.id), '{}') from public.enrollments e
  where e.student_id = any ((select app.family_students(p_permission))::uuid[])
    or e.batch_id in (select t.batch_id from app.teaching() t
      where t.institute_id = any ((select app.granted(p_permission, 'assigned'))::uuid[]))
$$;

create function app.scope_students(p_permission text)
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct e.student_id), '{}') || app.family_students(p_permission)
  from public.enrollments e
  where e.batch_id in (select t.batch_id from app.teaching() t
    where t.institute_id = any ((select app.granted(p_permission, 'assigned'))::uuid[]))
$$;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

select app.setup_table('number_sequences');
select app.setup_table('enquiries', true);
select app.setup_table('enquiry_followups');
select app.setup_table('admission_applications', true);
select app.setup_table('students', true);
select app.setup_table('guardians', true);
select app.setup_table('student_guardians', true);
select app.setup_table('enrollments', true);
select app.setup_table('enrollment_history');
select app.setup_table('student_documents', true);

create policy "Read enquiries" on public.enquiries for select to authenticated
  using (institute_id = any ((select app.granted('enquiries.read'))::uuid[]));
create policy "Read follow-ups" on public.enquiry_followups for select to authenticated
  using (institute_id = any ((select app.granted('enquiries.read'))::uuid[]));
create policy "Read applications" on public.admission_applications for select to authenticated
  using (institute_id = any ((select app.granted('applications.read'))::uuid[]));
create policy "Read students" on public.students for select to authenticated
  using (institute_id = any ((select app.granted('students.read'))::uuid[])
    or id = any ((select app.scope_students('students.read'))::uuid[]));
create policy "Read guardians" on public.guardians for select to authenticated
  using (institute_id = any ((select app.granted('guardians.read'))::uuid[])
    or user_id = (select auth.uid()));
create policy "Read guardian links" on public.student_guardians for select to authenticated
  using (institute_id = any ((select app.granted('guardians.read'))::uuid[])
    or exists (select 1 from public.guardians g where g.id = guardian_id and g.user_id = (select auth.uid())));
create policy "Read enrollments" on public.enrollments for select to authenticated
  using (institute_id = any ((select app.granted('enrollments.read'))::uuid[])
    or id = any ((select app.scope_enrollments('enrollments.read'))::uuid[]));
create policy "Read enrollment history" on public.enrollment_history for select to authenticated
  using (institute_id = any ((select app.granted('enrollments.read'))::uuid[]));
create policy "Read student documents" on public.student_documents for select to authenticated
  using (institute_id = any ((select app.granted('student_documents.read'))::uuid[]));

select app.manage_policy('enquiries', 'enquiries.manage',
  'prospect_name, phone, email, course_id, source, status, owner_id, notes');
select app.manage_policy('enquiry_followups', 'enquiries.manage',
  'enquiry_id, channel, notes, outcome, next_follow_up_on');
revoke update on public.enquiry_followups from authenticated;
grant update (completed_at) on public.enquiry_followups to authenticated;
select app.manage_policy('students', 'students.manage',
  'full_name, date_of_birth, gender, phone, email, address, status');
revoke insert on public.students from authenticated;
select app.manage_policy('guardians', 'guardians.manage', 'full_name, phone, email');
select app.manage_policy('student_guardians', 'guardians.manage',
  'student_id, guardian_id, relationship, is_primary, has_portal_access');
create policy "Manage delete" on public.student_guardians for delete to authenticated
  using (institute_id = any ((select app.granted('guardians.manage'))::uuid[]));
grant delete on public.student_guardians to authenticated;
select app.manage_policy('student_documents', 'student_documents.manage',
  'student_id, kind, title, storage_path, mime_type, size_bytes, archived_at');
revoke update on public.student_documents from authenticated;
grant update (archived_at) on public.student_documents to authenticated;

select app.manage_policy('admission_applications', 'applications.manage',
  'enquiry_id, applicant_name, date_of_birth, gender, phone, email, address, guardian_name, guardian_phone,
   guardian_email, guardian_relationship, course_id, academic_year_id, review_notes');
grant select on public.enrollments, public.enrollment_history to authenticated;

-- ---------------------------------------------------------------------------
-- Rules
-- ---------------------------------------------------------------------------

create function app.on_application_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_year text := to_char(app.today(new.institute_id), 'YYYY');
begin
  new.application_no := format('APP/%s/%s', v_year,
    lpad(app.next_number(new.institute_id, 'application', v_year)::text, 5, '0'));
  if new.enquiry_id is not null then
    update public.enquiries set status = 'applied'
      where id = new.enquiry_id and institute_id = new.institute_id;
  end if;
  return new;
end $$;
create trigger number_application before insert on public.admission_applications
  for each row execute function app.on_application_insert();

create function app.lock_decided_application() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.status not in ('submitted', 'under_review') and
     (to_jsonb(new) - array['status', 'updated_at', 'converted_student_id'])
       <> (to_jsonb(old) - array['status', 'updated_at', 'converted_student_id']) then
    perform app.fail('invalid_state', 'A decided application cannot be edited');
  end if;
  return new;
end $$;
create trigger lock_decided before update on public.admission_applications
  for each row execute function app.lock_decided_application();

create function app.application_for_update(p_id uuid, p_permission text)
returns public.admission_applications language plpgsql security definer set search_path = '' as $$
declare v_app public.admission_applications;
begin
  select * into v_app from public.admission_applications where id = p_id for update;
  if not found or not app.has(v_app.institute_id, 'applications.read') then
    perform app.fail('not_found');
  end if;
  perform app.require(v_app.institute_id, p_permission);
  return v_app;
end $$;

create function public.move_application(p_application_id uuid, p_status text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_app public.admission_applications := app.application_for_update(p_application_id, 'applications.manage');
begin
  if not ((v_app.status = 'submitted' and p_status in ('under_review', 'withdrawn'))
       or (v_app.status = 'under_review' and p_status in ('submitted', 'withdrawn'))
       or (v_app.status = 'approved' and p_status = 'withdrawn')) then
    perform app.fail('invalid_state');
  end if;
  update public.admission_applications set status = p_status where id = p_application_id;
end $$;

create function public.decide_application(p_application_id uuid, p_decision text, p_reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_app public.admission_applications := app.application_for_update(p_application_id, 'applications.approve');
begin
  if v_app.status <> 'under_review' then perform app.fail('invalid_state'); end if;
  if p_decision is null or p_decision not in ('approved', 'rejected') then perform app.fail('invalid_input'); end if;
  if p_decision = 'rejected' and nullif(trim(p_reason), '') is null then
    perform app.fail('invalid_input', 'Give a reason for the rejection');
  end if;
  update public.admission_applications set status = p_decision, decision_reason = nullif(trim(p_reason), ''),
    decided_by = (select auth.uid()), decided_at = now() where id = p_application_id;
end $$;

create function app.enroll(p_institute uuid, p_student uuid, p_batch uuid, p_reason text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_batch public.batches;
  v_id uuid;
begin
  -- The lock makes the capacity check safe when several people enroll at once.
  select * into v_batch from public.batches where id = p_batch and institute_id = p_institute for update;
  if not found then perform app.fail('not_found', 'Batch not found'); end if;
  if v_batch.status <> 'active' then perform app.fail('invalid_state', 'The batch is closed'); end if;
  if (select count(*) from public.enrollments where batch_id = p_batch and status = 'active') >= v_batch.capacity then
    perform app.fail('limit_exceeded', 'The batch is full');
  end if;
  insert into public.enrollments (institute_id, student_id, batch_id, enrolled_on)
    values (p_institute, p_student, p_batch, app.today(p_institute)) returning id into v_id;
  insert into public.enrollment_history (institute_id, enrollment_id, to_batch_id, to_status, reason, changed_by)
    values (p_institute, v_id, p_batch, 'active', p_reason, (select auth.uid()));
  return v_id;
exception when unique_violation then
  perform app.fail('duplicate', 'The student is already in this batch');
end $$;

create function public.convert_application(p_application_id uuid, p_batch_id uuid,
  p_existing_student_id uuid default null, p_confirm_new boolean default false)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_app public.admission_applications := app.application_for_update(p_application_id, 'admissions.convert');
  v_student uuid;
  v_guardian uuid;
  v_year text;
  v_match text;
begin
  -- A repeated request returns the first result.
  if v_app.status = 'converted' then return v_app.converted_student_id; end if;
  if v_app.status <> 'approved' then perform app.fail('invalid_state', 'Approve the application first'); end if;
  if not exists (select 1 from public.batches where id = p_batch_id and institute_id = v_app.institute_id
      and course_id = v_app.course_id and academic_year_id = v_app.academic_year_id) then
    perform app.fail('invalid_input', 'Choose a batch of the course and year applied for');
  end if;

  -- One conversion at a time per institute, so two staff cannot create the same student.
  perform pg_advisory_xact_lock(hashtextextended('convert:' || v_app.institute_id::text, 0));

  if p_existing_student_id is not null then
    select id into v_student from public.students
      where id = p_existing_student_id and institute_id = v_app.institute_id;
    if v_student is null then perform app.fail('not_found', 'Student not found'); end if;
  else
    select string_agg(admission_no, ', ') into v_match from public.students
      where institute_id = v_app.institute_id and date_of_birth = v_app.date_of_birth
        and app.name_key(full_name) = app.name_key(v_app.applicant_name);
    if v_match is not null and not coalesce(p_confirm_new, false) then
      perform app.fail('duplicate', 'A student with this name and birth date exists: ' || v_match);
    end if;
    v_year := to_char(app.today(v_app.institute_id), 'YYYY');
    insert into public.students (institute_id, admission_no, full_name, date_of_birth, gender, phone, email, address)
    values (v_app.institute_id,
      format('ADM/%s/%s', v_year, lpad(app.next_number(v_app.institute_id, 'admission', v_year)::text, 5, '0')),
      trim(v_app.applicant_name), v_app.date_of_birth, v_app.gender, v_app.phone, v_app.email, v_app.address)
    returning id into v_student;
  end if;

  select id into v_guardian from public.guardians
    where institute_id = v_app.institute_id and app.phone_key(phone) = app.phone_key(v_app.guardian_phone)
      and app.name_key(full_name) = app.name_key(v_app.guardian_name) limit 1;
  if v_guardian is null then
    insert into public.guardians (institute_id, full_name, phone, email)
    values (v_app.institute_id, trim(v_app.guardian_name), v_app.guardian_phone, v_app.guardian_email)
    returning id into v_guardian;
  end if;
  insert into public.student_guardians (institute_id, student_id, guardian_id, relationship, is_primary)
  values (v_app.institute_id, v_student, v_guardian, v_app.guardian_relationship,
    not exists (select 1 from public.student_guardians where student_id = v_student and is_primary))
  on conflict do nothing;

  perform app.enroll(v_app.institute_id, v_student, p_batch_id, 'Admission ' || v_app.application_no);
  update public.admission_applications set status = 'converted', converted_student_id = v_student
    where id = p_application_id;
  if v_app.enquiry_id is not null then
    update public.enquiries set status = 'admitted' where id = v_app.enquiry_id;
  end if;
  return v_student;
end $$;

create function public.enroll_student(p_student_id uuid, p_batch_id uuid, p_reason text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_institute uuid;
begin
  select institute_id into v_institute from public.students where id = p_student_id;
  if v_institute is null or not app.has(v_institute, 'enrollments.manage') then perform app.fail('not_found'); end if;
  if nullif(trim(p_reason), '') is null then perform app.fail('invalid_input', 'Give a reason'); end if;
  return app.enroll(v_institute, p_student_id, p_batch_id, trim(p_reason));
end $$;

create function public.change_enrollment(p_enrollment_id uuid, p_batch_id uuid, p_status text, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_old public.enrollments;
  v_batch public.batches;
  v_to_batch uuid;
begin
  select * into v_old from public.enrollments where id = p_enrollment_id for update;
  if not found or not app.has(v_old.institute_id, 'enrollments.manage') then perform app.fail('not_found'); end if;
  if v_old.status <> 'active' then perform app.fail('invalid_state', 'The enrollment has ended'); end if;
  if nullif(trim(p_reason), '') is null then perform app.fail('invalid_input', 'Give a reason'); end if;
  if p_status is null or p_status not in ('active', 'completed', 'withdrawn') then perform app.fail('invalid_input'); end if;
  v_to_batch := coalesce(p_batch_id, v_old.batch_id);
  if v_to_batch = v_old.batch_id and p_status = 'active' then
    perform app.fail('invalid_input', 'Nothing changes');
  end if;
  if v_to_batch <> v_old.batch_id then
    select * into v_batch from public.batches
      where id = v_to_batch and institute_id = v_old.institute_id for update;
    if not found or v_batch.status <> 'active' then perform app.fail('invalid_input', 'Choose an open batch'); end if;
    -- Fees and results belong to a course and year, so a transfer stays inside them.
    if not exists (select 1 from public.batches b where b.id = v_old.batch_id
        and b.course_id = v_batch.course_id and b.academic_year_id = v_batch.academic_year_id) then
      perform app.fail('invalid_input', 'For another course or year, end this enrollment and add a new one');
    end if;
    if (select count(*) from public.enrollments where batch_id = v_to_batch and status = 'active') >= v_batch.capacity then
      perform app.fail('limit_exceeded', 'The batch is full');
    end if;
  end if;
  update public.enrollments set batch_id = v_to_batch, status = p_status,
    ended_on = case when p_status <> 'active' then app.today(v_old.institute_id) end where id = p_enrollment_id;
  insert into public.enrollment_history
    (institute_id, enrollment_id, from_batch_id, to_batch_id, from_status, to_status, reason, changed_by)
  values (v_old.institute_id, p_enrollment_id, v_old.batch_id, v_to_batch, v_old.status, p_status,
    trim(p_reason), (select auth.uid()));
exception when unique_violation then
  perform app.fail('duplicate', 'The student is already in that batch');
end $$;

create function public.find_enquiry_matches(p_institute_id uuid, p_phone text, p_except uuid default null)
returns table (id uuid, prospect_name text, status text)
language sql stable security invoker set search_path = '' as $$
  select e.id, e.prospect_name, e.status from public.enquiries e
  where e.institute_id = p_institute_id and app.phone_key(e.phone) = app.phone_key(p_phone)
    and e.id is distinct from p_except
  order by e.created_at desc limit 5
$$;

-- Staff who can own an enquiry.
create function public.list_admission_owners(p_institute_id uuid)
returns table (user_id uuid, full_name text)
language sql stable security definer set search_path = '' as $$
  select distinct p.id, p.full_name from public.institute_memberships m
  join public.profiles p on p.id = m.user_id
  join public.membership_roles r on r.membership_id = m.id and r.role_key in ('admission_staff', 'administrator')
  where m.institute_id = p_institute_id and m.status = 'active' and app.has(p_institute_id, 'enquiries.read')
  order by 2
$$;

create function public.verify_student_document(p_document_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_institute uuid;
begin
  select institute_id into v_institute from public.student_documents where id = p_document_id;
  if v_institute is null or not app.has(v_institute, 'student_documents.manage') then perform app.fail('not_found'); end if;
  update public.student_documents set verified_by = (select auth.uid()), verified_at = now()
    where id = p_document_id and verified_at is null;
end $$;

-- ---------------------------------------------------------------------------
-- Invitations. The Edge Function creates the Auth user; these decide and record.
-- ---------------------------------------------------------------------------

-- Called as the person who invites. Returns who to invite, or refuses.
create function public.prepare_invitation(p_institute_id uuid, p_kind text, p_target_id uuid,
  p_email text, p_full_name text, p_role_keys text[])
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_email text := lower(trim(p_email));
  v_name text := trim(p_full_name);
  v_roles text[] := p_role_keys;
  v_user uuid;
begin
  if p_kind = 'member' then
    perform app.require(p_institute_id, 'users.manage');
    if coalesce(cardinality(v_roles), 0) = 0 or v_roles && array['student', 'parent']
       or exists (select 1 from unnest(v_roles) k where k not in (select key from public.roles)) then
      perform app.fail('invalid_input', 'Invite students and parents from the student record');
    end if;
  elsif p_kind = 'student' then
    perform app.require(p_institute_id, 'students.manage');
    select lower(trim(email)), full_name, user_id into v_email, v_name, v_user from public.students
      where id = p_target_id and institute_id = p_institute_id;
    if not found then perform app.fail('not_found'); end if;
    v_roles := array['student'];
  elsif p_kind = 'guardian' then
    perform app.require(p_institute_id, 'guardians.manage');
    select lower(trim(email)), full_name, user_id into v_email, v_name, v_user from public.guardians
      where id = p_target_id and institute_id = p_institute_id;
    if not found then perform app.fail('not_found'); end if;
    v_roles := array['parent'];
  else
    perform app.fail('invalid_input');
  end if;
  if v_user is not null then perform app.fail('duplicate', 'This person already has access'); end if;
  if v_email is null or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    perform app.fail('invalid_input', 'Add a valid email address first');
  end if;
  return jsonb_build_object('email', v_email, 'full_name', v_name, 'role_keys', v_roles,
    'user_id', (select id from public.profiles where lower(email) = v_email));
end $$;

-- Called by the Edge Function with the secret key after the Auth user exists.
create function public.complete_invitation(p_institute_id uuid, p_kind text, p_target_id uuid,
  p_user_id uuid, p_role_keys text[], p_actor_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_member uuid;
begin
  if p_kind = 'member' and exists (select 1 from public.institute_memberships m
      join public.membership_roles r on r.membership_id = m.id and r.role_key not in ('student', 'parent')
      where m.institute_id = p_institute_id and m.user_id = p_user_id) then
    perform app.fail('duplicate', 'This person already has access');
  end if;
  -- Never re-enable a disabled member through an invitation.
  if exists (select 1 from public.institute_memberships
      where institute_id = p_institute_id and user_id = p_user_id and status = 'disabled') then
    perform app.fail('invalid_state', 'This account is disabled. An administrator can enable it.');
  end if;
  insert into public.institute_memberships (institute_id, user_id) values (p_institute_id, p_user_id)
    on conflict (institute_id, user_id) do update set updated_at = now() returning id into v_member;
  insert into public.membership_roles (institute_id, membership_id, role_key, granted_by)
    select p_institute_id, v_member, k, p_actor_id from unnest(p_role_keys) k on conflict do nothing;
  if p_kind = 'student' then
    update public.students set user_id = p_user_id
      where id = p_target_id and institute_id = p_institute_id and user_id is null;
    if not found then perform app.fail('duplicate'); end if;
  elsif p_kind = 'guardian' then
    update public.guardians set user_id = p_user_id
      where id = p_target_id and institute_id = p_institute_id and user_id is null;
    if not found then perform app.fail('duplicate'); end if;
  end if;
  insert into public.audit_logs (institute_id, actor_id, action, entity_type, entity_id, after)
    values (p_institute_id, p_actor_id, 'invite', p_kind, p_user_id::text, to_jsonb(p_role_keys));
exception when unique_violation then
  perform app.fail('duplicate', 'This account is already linked to another record');
end $$;

grant execute on function app.phone_key(text), app.name_key(text), app.scope_enrollments(text),
  app.scope_students(text), app.family_students(text) to authenticated;
grant execute on function public.move_application(uuid, text), public.decide_application(uuid, text, text),
  public.convert_application(uuid, uuid, uuid, boolean), public.enroll_student(uuid, uuid, text),
  public.change_enrollment(uuid, uuid, text, text), public.find_enquiry_matches(uuid, text, uuid),
  public.list_admission_owners(uuid), public.verify_student_document(uuid),
  public.prepare_invitation(uuid, text, uuid, text, text, text[]) to authenticated;
grant execute on function public.complete_invitation(uuid, text, uuid, uuid, text[], uuid) to service_role;

-- ---------------------------------------------------------------------------
-- Private files
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('institute-assets', 'institute-assets', false, 1048576, array['image/png', 'image/jpeg', 'image/webp']),
  ('student-documents', 'student-documents', false, 10485760,
    array['application/pdf', 'image/png', 'image/jpeg', 'image/webp']);

create function app.path_uuid(p_name text, p_part integer)
returns uuid language plpgsql immutable set search_path = '' as $$
begin
  return split_part(p_name, '/', p_part)::uuid;
exception when invalid_text_representation then
  return null;
end $$;
grant execute on function app.path_uuid(text, integer) to authenticated;

create policy "Read institute assets" on storage.objects for select to authenticated
  using (bucket_id = 'institute-assets'
    and app.path_uuid(name, 1) = any ((select app.member_institutes())::uuid[]));
create policy "Upload institute assets" on storage.objects for insert to authenticated
  with check (bucket_id = 'institute-assets'
    and app.path_uuid(name, 1) = any ((select app.granted('institute.manage'))::uuid[]));
create policy "Read student documents" on storage.objects for select to authenticated
  using (bucket_id = 'student-documents'
    and app.path_uuid(name, 1) = any ((select app.granted('student_documents.read'))::uuid[]));
create policy "Upload student documents" on storage.objects for insert to authenticated
  with check (bucket_id = 'student-documents'
    and app.path_uuid(name, 1) = any ((select app.granted('student_documents.manage'))::uuid[])
    and exists (select 1 from public.students s
      where s.id = app.path_uuid(name, 2) and s.institute_id = app.path_uuid(name, 1)));
