-- Student ID cards, certificates and leave applications.
insert into public.permissions (key, description) values
  ('student_cards.read', 'View student ID cards'),
  ('student_cards.manage', 'Issue and block student ID cards'),
  ('certificates.read', 'View certificates'),
  ('certificates.manage', 'Issue and revoke certificates'),
  ('leave.read', 'View leave applications of students'),
  ('leave.request', 'Apply for leave'),
  ('leave.decide', 'Approve or reject leave applications');
insert into public.role_permissions (role_key, permission_key, scope) values
  ('administrator', 'student_cards.read', 'institute'), ('administrator', 'student_cards.manage', 'institute'),
  ('administrator', 'certificates.read', 'institute'), ('administrator', 'certificates.manage', 'institute'),
  ('administrator', 'leave.read', 'institute'), ('administrator', 'leave.decide', 'institute'),
  ('admission_staff', 'student_cards.read', 'institute'), ('admission_staff', 'student_cards.manage', 'institute'),
  ('admission_staff', 'certificates.read', 'institute'), ('admission_staff', 'certificates.manage', 'institute'),
  ('teacher', 'leave.read', 'assigned'), ('teacher', 'leave.decide', 'assigned'),
  ('student', 'student_cards.read', 'own'), ('student', 'certificates.read', 'own'),
  ('student', 'leave.read', 'own'), ('student', 'leave.request', 'own'),
  ('parent', 'student_cards.read', 'linked'), ('parent', 'certificates.read', 'linked'),
  ('parent', 'leave.read', 'linked'), ('parent', 'leave.request', 'linked');

-- ---------------------------------------------------------------------------
-- ID cards
-- ---------------------------------------------------------------------------

create table public.student_cards (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  student_id uuid not null,
  -- The QR code holds only this random value. It means nothing outside EduMame.
  token uuid not null unique default gen_random_uuid(),
  issued_on date not null,
  valid_until date not null,
  issued_by uuid references public.profiles (id) on delete set null,
  revoked_at timestamptz,
  revoke_reason text check (length(revoke_reason) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (institute_id, id),
  foreign key (institute_id, student_id) references public.students (institute_id, id),
  check (valid_until > issued_on),
  check ((revoked_at is null) = (revoke_reason is null))
);
create unique index student_cards_one_active on public.student_cards (student_id) where revoked_at is null;
create index on public.student_cards (institute_id, student_id);

-- Issues a card to each chosen student. A card that still works is kept, and an expired one is replaced.
create function public.issue_student_cards(p_institute_id uuid, p_student_ids uuid[], p_valid_until date)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_today date := app.today(p_institute_id);
  v_count int;
begin
  perform app.require(p_institute_id, 'student_cards.manage');
  if p_valid_until is null or p_valid_until <= v_today or p_valid_until > v_today + 1830 then
    perform app.fail('invalid_input', 'Choose an end date within the next five years');
  end if;
  if coalesce(cardinality(p_student_ids), 0) not between 1 and 1000 then
    perform app.fail('invalid_input', 'Choose between 1 and 1000 students');
  end if;
  update public.student_cards set revoked_at = now(), revoke_reason = 'Expired'
    where institute_id = p_institute_id and student_id = any (p_student_ids) and revoked_at is null and valid_until < v_today;
  insert into public.student_cards (institute_id, student_id, issued_on, valid_until, issued_by)
    select s.institute_id, s.id, v_today, p_valid_until, auth.uid() from public.students s
    where s.institute_id = p_institute_id and s.id = any (p_student_ids) and s.status = 'active'
    on conflict (student_id) where revoked_at is null do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end $$;

create function public.revoke_student_card(p_card_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.student_cards;
begin
  select * into v from public.student_cards where id = p_card_id for update;
  if not found or not app.has(v.institute_id, 'student_cards.manage') then
    perform app.fail('not_found');
  end if;
  if v.revoked_at is not null then
    perform app.fail('invalid_state', 'This card is already blocked');
  end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then
    perform app.fail('invalid_input', 'Give a reason');
  end if;
  update public.student_cards set revoked_at = now(), revoke_reason = trim(p_reason) where id = v.id;
end $$;

-- The family sees the photo on the card, but no other document.
create policy "Families read the photo" on public.student_documents for select to authenticated
  using (kind = 'photo' and archived_at is null
    and student_id = any ((select app.family_students('student_cards.read'))::uuid[]));
create policy "Families read the photo file" on storage.objects for select to authenticated
  using (bucket_id = 'student-documents' and exists (select 1 from public.student_documents d
    where d.storage_path = name and d.kind = 'photo' and d.archived_at is null
      and d.student_id = any ((select app.family_students('student_cards.read'))::uuid[])));

-- ---------------------------------------------------------------------------
-- Certificates
-- ---------------------------------------------------------------------------

create table public.certificates (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  certificate_no text not null,
  student_id uuid not null,
  kind text not null check (kind in ('bonafide', 'completion', 'character', 'achievement', 'transfer', 'other')),
  title text not null check (length(trim(title)) between 1 and 150),
  body text not null check (length(trim(body)) between 10 and 3000),
  issued_on date not null,
  issued_by uuid references public.profiles (id) on delete set null,
  -- Names as they were on the day of issue.
  snapshot jsonb not null,
  revoked_at timestamptz,
  revoke_reason text check (length(revoke_reason) <= 500),
  created_at timestamptz not null default now(),
  unique (institute_id, id),
  unique (institute_id, certificate_no),
  foreign key (institute_id, student_id) references public.students (institute_id, id),
  check ((revoked_at is null) = (revoke_reason is null))
);
create index on public.certificates (institute_id, student_id);

create function public.issue_certificate(p_student_id uuid, p_kind text, p_title text, p_body text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  s public.students;
  v_id uuid;
  v_year text;
begin
  select * into s from public.students where id = p_student_id;
  if not found or not app.has(s.institute_id, 'certificates.manage') then
    perform app.fail('not_found');
  end if;
  v_year := app.financial_year(app.today(s.institute_id));
  insert into public.certificates (institute_id, certificate_no, student_id, kind, title, body, issued_on, issued_by, snapshot)
    select s.institute_id,
      format('CERT/%s/%s', v_year, lpad(app.next_number(s.institute_id, 'certificate', v_year)::text, 5, '0')),
      s.id, p_kind, trim(p_title), trim(p_body), app.today(s.institute_id), auth.uid(),
      jsonb_build_object('institute', jsonb_build_object('name', i.name, 'address', t.address, 'phone', t.phone, 'email', t.email),
        'student', jsonb_build_object('name', s.full_name, 'admission_no', s.admission_no),
        'issued_by', (select full_name from public.profiles where id = auth.uid()))
    from public.institutes i join public.institute_settings t on t.institute_id = i.id where i.id = s.institute_id
    returning id into v_id;
  return v_id;
exception when check_violation or not_null_violation then
  perform app.fail('invalid_input', 'Enter a type, a title and a text of at least 10 letters');
end $$;

create function public.revoke_certificate(p_certificate_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.certificates;
begin
  select * into v from public.certificates where id = p_certificate_id for update;
  if not found or not app.has(v.institute_id, 'certificates.manage') then
    perform app.fail('not_found');
  end if;
  if v.revoked_at is not null then
    perform app.fail('invalid_state', 'This certificate is already revoked');
  end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then
    perform app.fail('invalid_input', 'Give a reason');
  end if;
  update public.certificates set revoked_at = now(), revoke_reason = trim(p_reason) where id = v.id;
end $$;

-- ---------------------------------------------------------------------------
-- Leave of students
-- ---------------------------------------------------------------------------

create table public.leave_requests (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  student_id uuid not null,
  starts_on date not null,
  ends_on date not null,
  reason text not null check (length(trim(reason)) between 3 and 500),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  requested_by uuid references public.profiles (id) on delete set null,
  decided_by uuid references public.profiles (id) on delete set null,
  decided_at timestamptz,
  decision_note text check (length(decision_note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (institute_id, id),
  foreign key (institute_id, student_id) references public.students (institute_id, id),
  check (ends_on between starts_on and starts_on + 60),
  constraint leave_requests_no_overlap exclude using gist
    (student_id with =, daterange(starts_on, ends_on, '[]') with &&) where (status in ('pending', 'approved'))
);
create index on public.leave_requests (institute_id, status, starts_on);

-- The teachers of the student today, or the administrators when there is none.
create function app.leave_deciders(p_institute uuid, p_student uuid)
returns uuid[] language sql stable security definer set search_path = '' as $$
  with teachers as (
    select distinct s.user_id from public.enrollments e
    join public.teacher_assignments t on t.batch_id = e.batch_id
      and app.today(p_institute) between t.starts_on and coalesce(t.ends_on, 'infinity')
    join public.staff_profiles s on s.id = t.staff_id
    where e.student_id = p_student and e.status = 'active')
  select coalesce((select array_agg(user_id) from teachers), (select array_agg(m.user_id)
    from public.institute_memberships m join public.membership_roles r on r.membership_id = m.id
    where m.institute_id = p_institute and m.status = 'active' and r.role_key = 'administrator'), '{}')
$$;

create function public.request_leave(p_student_id uuid, p_starts_on date, p_ends_on date, p_reason text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  s public.students;
  v_id uuid;
begin
  select * into s from public.students where id = p_student_id;
  if not found or not (p_student_id = any (app.family_students('leave.request')) or app.has(s.institute_id, 'leave.decide')) then
    perform app.fail('not_found');
  end if;
  if s.status <> 'active' then
    perform app.fail('invalid_state', 'This student is not active');
  end if;
  if p_starts_on < app.today(s.institute_id) - 7 then
    perform app.fail('invalid_input', 'Leave can start at most 7 days ago');
  end if;
  insert into public.leave_requests (institute_id, student_id, starts_on, ends_on, reason, requested_by)
    values (s.institute_id, s.id, p_starts_on, p_ends_on, trim(p_reason), auth.uid()) returning id into v_id;
  perform app.notify(s.institute_id, array_remove(app.leave_deciders(s.institute_id, s.id), auth.uid()), 'attendance',
    'Leave application: ' || s.full_name,
    to_char(p_starts_on, 'DD Mon YYYY') || ' to ' || to_char(p_ends_on, 'DD Mon YYYY'), '/leave', 'leave:' || v_id);
  return v_id;
exception
  when exclusion_violation then
    perform app.fail('duplicate', 'There is already an application for some of these days');
  when check_violation or not_null_violation then
    perform app.fail('invalid_input', 'Enter a reason, and an end date up to 60 days after the start');
end $$;

create function public.decide_leave(p_leave_id uuid, p_decision text, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.leave_requests;
begin
  select * into v from public.leave_requests where id = p_leave_id for update;
  if not found or not (app.has(v.institute_id, 'leave.decide') or v.student_id = any (app.scope_students('leave.decide'))) then
    perform app.fail('not_found');
  end if;
  if v.status <> 'pending' then
    perform app.fail('invalid_state', 'This application already has a decision');
  end if;
  if p_decision is null or p_decision not in ('approved', 'rejected') then
    perform app.fail('invalid_input');
  end if;
  if p_decision = 'rejected' and length(trim(coalesce(p_note, ''))) < 3 then
    perform app.fail('invalid_input', 'Give a reason');
  end if;
  update public.leave_requests set status = p_decision, decided_by = auth.uid(), decided_at = now(),
    decision_note = nullif(trim(coalesce(p_note, '')), '') where id = v.id;
  perform app.notify(v.institute_id, app.family_accounts(array(select id from public.enrollments where student_id = v.student_id)),
    'attendance', 'Leave ' || p_decision, to_char(v.starts_on, 'DD Mon YYYY') || ' to ' || to_char(v.ends_on, 'DD Mon YYYY'),
    '/leave', 'leave-decision:' || v.id);
end $$;

-- The family may withdraw an application until the leave starts, and a pending one at any time.
create function public.cancel_leave(p_leave_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.leave_requests;
begin
  select * into v from public.leave_requests where id = p_leave_id for update;
  if not found or not (v.student_id = any (app.family_students('leave.request')) or app.has(v.institute_id, 'leave.decide')) then
    perform app.fail('not_found');
  end if;
  if not (v.status = 'pending' or (v.status = 'approved' and v.starts_on > app.today(v.institute_id))) then
    perform app.fail('invalid_state', 'This leave can no longer be cancelled');
  end if;
  update public.leave_requests set status = 'cancelled' where id = v.id;
end $$;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

select app.setup_table('student_cards', true);
select app.setup_table('certificates', true);
select app.setup_table('leave_requests', true);
create policy "Read cards" on public.student_cards for select to authenticated
  using (institute_id = any ((select app.granted('student_cards.read'))::uuid[])
    or student_id = any ((select app.family_students('student_cards.read'))::uuid[]));
create policy "Read certificates" on public.certificates for select to authenticated
  using (institute_id = any ((select app.granted('certificates.read'))::uuid[])
    or student_id = any ((select app.family_students('certificates.read'))::uuid[]));
create policy "Read leave" on public.leave_requests for select to authenticated
  using (institute_id = any ((select app.granted('leave.read'))::uuid[])
    or student_id = any ((select app.scope_students('leave.read'))::uuid[]));
grant select on public.student_cards, public.certificates, public.leave_requests to authenticated;
grant execute on function public.issue_student_cards(uuid, uuid[], date), public.revoke_student_card(uuid, text),
  public.issue_certificate(uuid, text, text, text), public.revoke_certificate(uuid, text),
  public.request_leave(uuid, date, date, text), public.decide_leave(uuid, text, text), public.cancel_leave(uuid)
  to authenticated;
