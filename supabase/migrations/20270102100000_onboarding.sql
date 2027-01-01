-- Onboarding: a new person asks to join from a public page, the office decides, and the first sign-in is guided.

insert into public.permissions (key, description) values
  ('join_requests.manage', 'View and decide requests to join the institute');
insert into public.role_permissions (role_key, permission_key, scope) values
  ('administrator', 'join_requests.manage', 'institute'), ('admission_staff', 'join_requests.manage', 'institute');

alter table public.notifications drop constraint notifications_kind_check, add constraint notifications_kind_check
  check (kind in ('announcement', 'attendance', 'assignment', 'exam', 'result', 'fee', 'discussion', 'helpdesk', 'join_request'));
alter table public.notification_preferences drop constraint notification_preferences_kind_check,
  add constraint notification_preferences_kind_check
  check (kind in ('announcement', 'attendance', 'assignment', 'exam', 'result', 'fee', 'discussion', 'helpdesk', 'join_request'));

-- Off until an administrator opens it, so an institute never appears on a public page by surprise.
alter table public.institute_settings add column accepts_join_requests boolean not null default false;
grant update (accepts_join_requests) on public.institute_settings to authenticated;

create table public.join_requests (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null references public.institutes (id) on delete restrict,
  -- The address of the page where the visitor follows the request. Staff do not need it.
  token uuid not null unique default gen_random_uuid(),
  kind text not null check (kind in ('student', 'parent', 'staff')),
  status text not null default 'pending' check (status in ('pending', 'in_admission', 'approved', 'rejected')),
  -- The person who will sign in. For a student without an email address, the guardian signs in.
  full_name text not null check (length(trim(full_name)) between 1 and 150),
  email text check (length(email) <= 254 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone text check (phone is null or (length(phone) <= 20 and app.phone_key(phone) is not null)),
  message text check (length(message) <= 1000),
  -- Students
  date_of_birth date check (date_of_birth > '1900-01-01'),
  gender text check (gender in ('female', 'male', 'other', 'undisclosed')),
  address text check (length(address) <= 500),
  course_id uuid,
  guardian_name text check (length(trim(guardian_name)) between 1 and 150),
  guardian_phone text check (guardian_phone is null or (length(guardian_phone) <= 20 and app.phone_key(guardian_phone) is not null)),
  guardian_email text check (length(guardian_email) <= 254 and guardian_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  -- Students and parents
  relationship text check (relationship in ('mother', 'father', 'parent', 'guardian', 'other')),
  -- Parents
  child_name text check (length(trim(child_name)) between 1 and 150),
  child_date_of_birth date check (child_date_of_birth > '1900-01-01'),
  child_admission_no text check (length(child_admission_no) <= 40),
  -- Staff
  position_wanted text check (length(trim(position_wanted)) between 1 and 100),

  decision_reason text check (length(decision_reason) <= 500),
  decided_by uuid references public.profiles (id),
  decided_at timestamptz,
  application_id uuid,
  student_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (institute_id, course_id) references public.courses (institute_id, id),
  foreign key (institute_id, application_id) references public.admission_applications (institute_id, id),
  foreign key (institute_id, student_id) references public.students (institute_id, id),
  check (kind <> 'student' or (date_of_birth is not null and guardian_name is not null and guardian_phone is not null
    and relationship is not null and coalesce(email, guardian_email) is not null
    and lower(email) is distinct from lower(guardian_email))),
  check (kind <> 'parent' or (email is not null and phone is not null and relationship is not null
    and child_name is not null and child_date_of_birth is not null)),
  check (kind <> 'staff' or (email is not null and phone is not null and position_wanted is not null))
);
create index on public.join_requests (institute_id, status, created_at desc);
create index on public.join_requests (institute_id, created_at);
create index on public.join_requests (application_id);
create index on public.join_requests (student_id);

select app.setup_table('join_requests', true);

-- Requests for work at the institute are only for those who may give roles.
create policy "Read join requests" on public.join_requests for select to authenticated
  using (institute_id = any ((select app.granted('join_requests.manage'))::uuid[])
    and (kind <> 'staff' or institute_id = any ((select app.granted('users.manage'))::uuid[])));
grant select (id, institute_id, kind, status, full_name, email, phone, message, date_of_birth, gender, address, course_id,
  guardian_name, guardian_phone, guardian_email, relationship, child_name, child_date_of_birth, child_admission_no,
  position_wanted, decision_reason, decided_by, decided_at, application_id, student_id, created_at, updated_at)
  on public.join_requests to authenticated;

-- ---------------------------------------------------------------------------
-- For visitors. These four functions are all that someone without an account can call.
-- ---------------------------------------------------------------------------

create function public.list_join_institutes()
returns table (name text, slug text) language sql stable security definer set search_path = '' as $$
  select i.name, i.slug from public.institutes i join public.institute_settings s on s.institute_id = i.id
  where i.status = 'active' and s.accepts_join_requests order by i.name limit 100
$$;

create function public.get_join_page(p_slug text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', i.name, 'courses', coalesce((
    select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name) order by c.name)
    from public.courses c where c.institute_id = i.id and c.archived_at is null), '[]'))
  from public.institutes i join public.institute_settings s on s.institute_id = i.id
  where i.slug = p_slug and i.status = 'active' and s.accepts_join_requests
$$;

create function public.submit_join_request(p_slug text, p_request jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_institute uuid;
  r public.join_requests;
begin
  select i.id into v_institute from public.institutes i join public.institute_settings s on s.institute_id = i.id
    where i.slug = p_slug and i.status = 'active' and s.accepts_join_requests;
  if v_institute is null then
    perform app.fail('not_found', 'This institute does not take requests online');
  end if;

  r := jsonb_populate_record(null::public.join_requests, (
    select coalesce(jsonb_object_agg(f.key, nullif(trim(f.value), '')), '{}') from jsonb_each_text(p_request) f
    where f.key in ('kind', 'full_name', 'email', 'phone', 'message', 'date_of_birth', 'gender', 'address', 'course_id',
      'guardian_name', 'guardian_phone', 'guardian_email', 'relationship', 'child_name', 'child_date_of_birth',
      'child_admission_no', 'position_wanted')));
  r.email := lower(r.email);
  r.guardian_email := lower(r.guardian_email);
  if greatest(r.date_of_birth, r.child_date_of_birth) > app.today(v_institute) then
    perform app.fail('invalid_input', 'The date of birth is in the future');
  end if;
  if r.course_id is not null and not exists (select 1 from public.courses c
      where c.id = r.course_id and c.institute_id = v_institute and c.archived_at is null) then
    perform app.fail('invalid_input', 'Choose a course from the list');
  end if;

  -- Anyone can call this, so it stops before a flood fills the list. One at a time, so that the counts hold.
  perform pg_advisory_xact_lock(hashtextextended('join:' || v_institute::text, 0));
  if (select count(*) from public.join_requests j where j.institute_id = v_institute and j.created_at > now() - interval '1 hour') >= 60
    or (select count(*) from public.join_requests j where j.institute_id = v_institute and j.status = 'pending') >= 1000
    or (select count(*) from public.join_requests j where j.institute_id = v_institute and j.status = 'pending'
      and coalesce(j.email, j.guardian_email) = coalesce(r.email, r.guardian_email)) >= 3 then
    perform app.fail('limit_exceeded', 'Too many requests are waiting. Try again later, or contact the institute.');
  end if;

  insert into public.join_requests (institute_id, kind, full_name, email, phone, message, date_of_birth, gender, address,
    course_id, guardian_name, guardian_phone, guardian_email, relationship, child_name, child_date_of_birth,
    child_admission_no, position_wanted)
  values (v_institute, r.kind, r.full_name, r.email, r.phone, r.message, r.date_of_birth, r.gender, r.address,
    r.course_id, r.guardian_name, r.guardian_phone, r.guardian_email, r.relationship, r.child_name, r.child_date_of_birth,
    r.child_admission_no, r.position_wanted)
  returning * into r;

  perform app.notify(v_institute, array(
      select distinct m.user_id from public.institute_memberships m
      join public.membership_roles mr on mr.membership_id = m.id
      join public.role_permissions p on p.role_key = mr.role_key and p.scope = 'institute'
        and p.permission_key = case when r.kind = 'staff' then 'users.manage' else 'join_requests.manage' end
      where m.institute_id = v_institute and m.status = 'active'),
    'join_request', 'New request to join', r.full_name || ', ' || r.kind, '/join-requests/' || r.id, 'join:' || r.id);
  return r.token;
exception
  when check_violation or not_null_violation or invalid_text_representation or invalid_datetime_format
    or datetime_field_overflow or invalid_parameter_value then
    perform app.fail('invalid_input', 'Check the details and try again');
end $$;

-- What the visitor sees with the private link. No personal details, because links get forwarded.
create function public.get_join_request(p_token uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('institute', i.name, 'email', s.email, 'phone', s.phone, 'time_zone', s.time_zone,
    'created_at', j.created_at, 'reason', case when j.status = 'rejected' then j.decision_reason end,
    'status', case when j.status <> 'in_admission' then j.status
      when a.status = 'converted' then 'approved'
      when a.status in ('rejected', 'withdrawn') then 'rejected' else 'in_admission' end)
  from public.join_requests j join public.institutes i on i.id = j.institute_id and i.status = 'active'
  join public.institute_settings s on s.institute_id = i.id
  left join public.admission_applications a on a.id = j.application_id
  where j.token = p_token
$$;

-- ---------------------------------------------------------------------------
-- For the office
-- ---------------------------------------------------------------------------

create function app.pending_join_request(p_id uuid, p_kind text, variadic p_permissions text[])
returns public.join_requests language plpgsql security definer set search_path = '' as $$
declare
  r public.join_requests;
  v_permission text;
begin
  select * into r from public.join_requests where id = p_id for update;
  if not found or not app.has(r.institute_id, 'join_requests.manage')
     or (r.kind = 'staff' and not app.has(r.institute_id, 'users.manage')) then
    perform app.fail('not_found');
  end if;
  foreach v_permission in array p_permissions loop
    perform app.require(r.institute_id, v_permission);
  end loop;
  if r.status <> 'pending' then perform app.fail('invalid_state', 'This request is already decided'); end if;
  if p_kind is not null and r.kind <> p_kind then perform app.fail('invalid_state'); end if;
  return r;
end $$;

create function app.close_join_request(p_id uuid, p_status text, p_application uuid default null, p_student uuid default null,
  p_reason text default null)
returns void language sql security definer set search_path = '' as $$
  update public.join_requests set status = p_status, application_id = p_application, student_id = p_student,
    decision_reason = p_reason, decided_by = (select auth.uid()), decided_at = now() where id = p_id
$$;

-- An enquiry and an application, so that the admission reports count people who came through the website.
create function app.application_from_request(r public.join_requests, p_course uuid, p_year uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_enquiry uuid;
  v_application uuid;
begin
  insert into public.enquiries (institute_id, prospect_name, phone, email, course_id, source, notes)
    values (r.institute_id, trim(r.full_name), coalesce(r.phone, r.guardian_phone), coalesce(r.email, r.guardian_email),
      p_course, 'website', r.message) returning id into v_enquiry;
  insert into public.admission_applications (institute_id, enquiry_id, applicant_name, date_of_birth, gender, phone, email,
      address, guardian_name, guardian_phone, guardian_email, guardian_relationship, course_id, academic_year_id)
    values (r.institute_id, v_enquiry, trim(r.full_name), r.date_of_birth, r.gender, r.phone, r.email,
      r.address, trim(r.guardian_name), r.guardian_phone, r.guardian_email, r.relationship, p_course, p_year)
    returning id into v_application;
  return v_application;
exception when foreign_key_violation or not_null_violation then
  perform app.fail('invalid_input', 'Choose a course and year of this institute');
end $$;

-- For admission staff, who prepare an application but do not approve it.
create function public.forward_join_request(p_request_id uuid, p_course_id uuid, p_academic_year_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  r public.join_requests := app.pending_join_request(p_request_id, 'student', 'applications.manage');
  v_application uuid := app.application_from_request(r, p_course_id, p_academic_year_id);
begin
  perform app.close_join_request(r.id, 'in_admission', v_application);
  return v_application;
end $$;

-- All steps of an admission in one transaction, for someone who may do each of them. The steps keep their own checks.
create function public.admit_join_request(p_request_id uuid, p_batch_id uuid,
  p_existing_student_id uuid default null, p_confirm_new boolean default false)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  r public.join_requests := app.pending_join_request(p_request_id, 'student', 'applications.manage', 'applications.approve',
    'admissions.convert');
  b public.batches;
  v_application uuid;
  v_student uuid;
begin
  select * into b from public.batches where id = p_batch_id and institute_id = r.institute_id;
  if not found then perform app.fail('not_found', 'Batch not found'); end if;
  v_application := app.application_from_request(r, b.course_id, b.academic_year_id);
  perform public.move_application(v_application, 'under_review');
  perform public.decide_application(v_application, 'approved');
  v_student := public.convert_application(v_application, p_batch_id, p_existing_student_id, p_confirm_new);
  perform app.close_join_request(r.id, 'approved', v_application, v_student);
  return v_student;
end $$;

-- Links the parent to the child that the office found. Returns the guardian, who can then be invited.
create function public.approve_parent_request(p_request_id uuid, p_student_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  r public.join_requests := app.pending_join_request(p_request_id, 'parent', 'guardians.manage');
  g public.guardians;
begin
  if not exists (select 1 from public.students where id = p_student_id and institute_id = r.institute_id) then
    perform app.fail('not_found', 'Student not found');
  end if;
  -- The admission may have recorded this parent already.
  select x.* into g from public.guardians x where x.institute_id = r.institute_id
      and app.phone_key(x.phone) = app.phone_key(r.phone) and app.name_key(x.full_name) = app.name_key(r.full_name)
    order by (x.user_id is not null) desc, x.created_at limit 1 for update;
  if g.id is null then
    insert into public.guardians (institute_id, full_name, phone, email)
      values (r.institute_id, trim(r.full_name), r.phone, r.email) returning * into g;
  elsif nullif(trim(g.email), '') is null then
    update public.guardians set email = r.email where id = g.id;
  elsif lower(trim(g.email)) <> r.email then
    -- Otherwise someone who knows a name and a phone number could get into the records of a child.
    perform app.fail('duplicate', 'This guardian is on record with another email address. Check with the family and correct the student record first.');
  end if;
  if exists (select 1 from public.student_guardians where student_id = p_student_id and guardian_id = g.id
      and not has_portal_access) then
    perform app.fail('invalid_state', 'The portal is blocked for this guardian and student. Change it in the student record first.');
  end if;
  insert into public.student_guardians (institute_id, student_id, guardian_id, relationship, is_primary)
    values (r.institute_id, p_student_id, g.id, r.relationship,
      not exists (select 1 from public.student_guardians where student_id = p_student_id and is_primary))
    on conflict do nothing;
  perform app.close_join_request(r.id, 'approved', null, p_student_id);
  return g.id;
end $$;

-- After the invitation, which gives the roles.
create function public.approve_staff_request(p_request_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare r public.join_requests := app.pending_join_request(p_request_id, 'staff', 'users.manage');
begin
  if not exists (select 1 from public.profiles p
      join public.institute_memberships m on m.user_id = p.id and m.institute_id = r.institute_id and m.status = 'active'
      join public.membership_roles mr on mr.membership_id = m.id and mr.role_key not in ('student', 'parent')
      where lower(p.email) = r.email) then
    perform app.fail('invalid_state', 'Invite this person first');
  end if;
  perform app.close_join_request(r.id, 'approved');
end $$;

create function public.reject_join_request(p_request_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare r public.join_requests := app.pending_join_request(p_request_id, null, 'join_requests.manage');
begin
  if nullif(trim(p_reason), '') is null or length(trim(p_reason)) > 500 then
    perform app.fail('invalid_input', 'Give a reason of at most 500 characters');
  end if;
  perform app.close_join_request(r.id, 'rejected', null, null, trim(p_reason));
end $$;

-- ---------------------------------------------------------------------------
-- The first sign-in
-- ---------------------------------------------------------------------------

alter table public.profiles add column onboarded_at timestamptz;
-- People who already use EduMame need no introduction. Those who never signed in still get it.
update public.profiles p set onboarded_at = now()
  from auth.users u where u.id = p.id and u.last_sign_in_at is not null;

create function public.finish_onboarding()
returns void language sql security definer set search_path = '' as $$
  update public.profiles set onboarded_at = coalesce(onboarded_at, now()) where id = (select auth.uid())
$$;

revoke execute on function app.pending_join_request(uuid, text, text[]), app.close_join_request(uuid, text, uuid, uuid, text),
  app.application_from_request(public.join_requests, uuid, uuid),
  public.list_join_institutes(), public.get_join_page(text), public.submit_join_request(text, jsonb), public.get_join_request(uuid),
  public.forward_join_request(uuid, uuid, uuid), public.admit_join_request(uuid, uuid, uuid, boolean),
  public.approve_parent_request(uuid, uuid), public.approve_staff_request(uuid), public.reject_join_request(uuid, text),
  public.finish_onboarding() from public, anon;
grant execute on function public.list_join_institutes(), public.get_join_page(text), public.submit_join_request(text, jsonb),
  public.get_join_request(uuid) to anon, authenticated;
grant execute on function public.forward_join_request(uuid, uuid, uuid), public.admit_join_request(uuid, uuid, uuid, boolean),
  public.approve_parent_request(uuid, uuid), public.approve_staff_request(uuid), public.reject_join_request(uuid, text),
  public.finish_onboarding() to authenticated;
