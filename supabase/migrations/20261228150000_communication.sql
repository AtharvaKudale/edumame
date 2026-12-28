-- Milestone 9: announcements, notifications and fee reminders.

-- Accounts of a student and of the guardians with portal access.
create function app.family_accounts(p_enrollments uuid[])
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct u.user_id), '{}') from public.enrollments e
  cross join lateral (
    select s.user_id from public.students s where s.id = e.student_id
    union all
    select g.user_id from public.student_guardians sg join public.guardians g on g.id = sg.guardian_id
      where sg.student_id = e.student_id and sg.has_portal_access
  ) u
  where e.id = any (p_enrollments) and u.user_id is not null
$$;

create table public.notification_preferences (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('announcement', 'attendance', 'assignment', 'exam', 'result', 'fee')),
  is_enabled boolean not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, kind)
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null references public.institutes (id),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('announcement', 'attendance', 'assignment', 'exam', 'result', 'fee')),
  title text not null,
  body text,
  link text check (link like '/%' and link not like '//%'),
  dedupe_key text not null,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  -- The same event never notifies the same person twice, even if a job runs again.
  unique (user_id, dedupe_key)
);
create index on public.notifications (user_id, created_at desc);
create index notifications_unread on public.notifications (user_id) where read_at is null;

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null references public.institutes (id),
  title text not null check (length(trim(title)) between 1 and 150),
  body text not null check (length(trim(body)) between 1 and 10000),
  -- Empty means every role.
  audience_roles text[] not null default '{}'
    check (audience_roles <@ array['administrator', 'admission_staff', 'accountant', 'teacher', 'student', 'parent']),
  expires_on date,
  withdrawn_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (institute_id, id)
);
create index on public.announcements (institute_id, created_at desc);

-- No rows means the whole institute.
create table public.announcement_batches (
  institute_id uuid not null,
  announcement_id uuid not null,
  batch_id uuid not null,
  primary key (announcement_id, batch_id),
  foreign key (institute_id, announcement_id) references public.announcements (institute_id, id),
  foreign key (institute_id, batch_id) references public.batches (institute_id, id)
);
create index on public.announcement_batches (batch_id);

select app.setup_table('notification_preferences');
select app.setup_table('notifications');
select app.setup_table('announcements', true);
select app.setup_table('announcement_batches');

create function app.notify(p_institute uuid, p_users uuid[], p_kind text, p_title text, p_body text, p_link text, p_key text)
returns void language sql security definer set search_path = '' as $$
  insert into public.notifications (institute_id, user_id, kind, title, body, link, dedupe_key)
  select p_institute, m.user_id, p_kind, p_title, p_body, p_link, p_key
  from public.institute_memberships m
  where m.institute_id = p_institute and m.status = 'active' and m.user_id = any (p_users)
    and not exists (select 1 from public.notification_preferences f
      where f.user_id = m.user_id and f.kind = p_kind and not f.is_enabled)
  on conflict (user_id, dedupe_key) do nothing
$$;

-- People with one of the roles who are connected to one of the batches. Members of
-- staff other than teachers are only reached by announcements for the whole institute.
create function app.announcement_accounts(p_announcement uuid)
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct m.user_id), '{}')
  from public.announcements a
  join public.institute_memberships m on m.institute_id = a.institute_id and m.status = 'active'
  join public.membership_roles r on r.membership_id = m.id
    and (a.audience_roles = '{}' or r.role_key = any (a.audience_roles))
  where a.id = p_announcement and (
    not exists (select 1 from public.announcement_batches b where b.announcement_id = a.id)
    or (r.role_key in ('student', 'parent') and m.user_id = any ((select app.family_accounts(array(
      select e.id from public.enrollments e join public.announcement_batches b on b.batch_id = e.batch_id
      where b.announcement_id = a.id and e.status = 'active')))::uuid[]))
    or (r.role_key = 'teacher' and exists (
      select 1 from public.staff_profiles s join public.teacher_assignments t on t.staff_id = s.id
      join public.announcement_batches b on b.batch_id = t.batch_id and b.announcement_id = a.id
      where s.user_id = m.user_id and s.institute_id = a.institute_id
        and app.today(a.institute_id) between t.starts_on and coalesce(t.ends_on, 'infinity'))))
$$;

create function app.my_announcements()
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(a.id), '{}') from public.announcements a
  where a.institute_id = any ((select app.granted('announcements.read', 'own'))::uuid[])
    and a.withdrawn_at is null and (a.expires_on is null or a.expires_on >= app.today(a.institute_id))
    and (select auth.uid()) = any ((select app.announcement_accounts(a.id))::uuid[])
$$;

create function public.publish_announcement(p_institute_id uuid, p_title text, p_body text, p_roles text[],
  p_batch_ids uuid[], p_expires_on date)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_batches uuid[] := coalesce(p_batch_ids, '{}');
begin
  if not app.has(p_institute_id, 'announcements.publish') then
    -- A teacher addresses the students and parents of batches they teach today.
    if v_batches = '{}' or exists (select 1 from unnest(v_batches) b where not exists (
        select 1 from app.teaching() t where t.batch_id = b and t.institute_id = p_institute_id
          and t.institute_id = any ((select app.granted('announcements.publish', 'assigned'))::uuid[]))) then
      perform app.fail('not_permitted', 'Choose only batches that you teach');
    end if;
    if coalesce(p_roles, '{}') = '{}' or not p_roles <@ array['student', 'parent'] then
      perform app.fail('not_permitted', 'Choose students, parents or both');
    end if;
  end if;
  if p_expires_on < app.today(p_institute_id) then
    perform app.fail('invalid_input', 'The last day is in the past');
  end if;
  insert into public.announcements (institute_id, title, body, audience_roles, expires_on, created_by)
    values (p_institute_id, trim(p_title), trim(p_body), coalesce(p_roles, '{}'), p_expires_on, auth.uid())
    returning id into v_id;
  insert into public.announcement_batches (institute_id, announcement_id, batch_id)
    select distinct p_institute_id, v_id, b from unnest(v_batches) b;
  perform app.notify(p_institute_id, array_remove(app.announcement_accounts(v_id), auth.uid()), 'announcement',
    trim(p_title), left(trim(p_body), 200), '/announcements', 'announcement:' || v_id);
  return v_id;
exception
  when check_violation or not_null_violation then
    perform app.fail('invalid_input', 'Give a title and a text');
  when foreign_key_violation then
    perform app.fail('not_found');
end $$;

create function public.withdraw_announcement(p_announcement_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare a public.announcements;
begin
  select * into a from public.announcements where id = p_announcement_id for update;
  if not found or not (app.has(a.institute_id, 'announcements.publish')
      or (a.created_by = auth.uid() and a.institute_id = any ((select app.granted('announcements.publish', 'assigned'))::uuid[]))) then
    perform app.fail('not_found');
  end if;
  if a.withdrawn_at is not null then
    perform app.fail('invalid_state', 'This announcement is already withdrawn');
  end if;
  update public.announcements set withdrawn_at = now() where id = a.id;
  delete from public.notifications where dedupe_key = 'announcement:' || a.id;
end $$;

create policy "Read announcements" on public.announcements for select to authenticated
  using (institute_id = any ((select app.granted('announcements.publish'))::uuid[])
    or created_by = (select auth.uid()) or id = any ((select app.my_announcements())::uuid[]));
create policy "Read audiences" on public.announcement_batches for select to authenticated
  using (institute_id = any ((select app.granted('announcements.publish'))::uuid[])
    or exists (select 1 from public.announcements a where a.id = announcement_id and a.created_by = (select auth.uid())));
create policy "Read own notifications" on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Mark own notifications" on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Own preferences" on public.notification_preferences for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select on public.announcements, public.announcement_batches, public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant select, insert (user_id, kind, is_enabled), update (user_id, kind, is_enabled)
  on public.notification_preferences to authenticated;

-- ---------------------------------------------------------------------------
-- Events
-- ---------------------------------------------------------------------------

create function app.notify_absence() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v record;
begin
  if new.status <> 'absent' or (tg_op = 'UPDATE' and old.status = 'absent') then
    return null;
  end if;
  select s.held_on, u.name as subject, st.full_name into v
    from public.attendance_sessions s join public.subjects u on u.id = s.subject_id
    join public.enrollments e on e.id = new.enrollment_id join public.students st on st.id = e.student_id
    where s.id = new.session_id;
  perform app.notify(new.institute_id, app.family_accounts(array[new.enrollment_id]), 'attendance',
    v.full_name || ' was marked absent', v.subject || ', ' || to_char(v.held_on, 'DD Mon YYYY'), '/attendance',
    'absence:' || new.id);
  return null;
end $$;
create trigger notify_absence after insert or update of status on public.attendance_records
  for each row execute function app.notify_absence();

create function app.batch_enrollments(p_batches uuid[])
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(id), '{}') from public.enrollments where batch_id = any (p_batches) and status = 'active'
$$;

create function app.notify_assignment() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.published_at is not null then
    perform app.notify(new.institute_id, app.family_accounts(app.batch_enrollments(array[new.batch_id])), 'assignment',
      'New assignment: ' || new.title, null, '/assignments/' || new.id, 'assignment:' || new.id);
  end if;
  return null;
end $$;
create trigger notify_assignment after insert or update of published_at on public.assignments
  for each row execute function app.notify_assignment();

create function app.notify_marks() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v record;
begin
  if new.published_at is not null then
    select s.enrollment_id, a.id, a.title into v from public.assignment_submissions s
      join public.assignments a on a.id = s.assignment_id where s.id = new.submission_id;
    perform app.notify(new.institute_id, app.family_accounts(array[v.enrollment_id]), 'result',
      'Marks for ' || v.title, null, '/assignments/' || v.id, 'marks:' || new.id);
  end if;
  return null;
end $$;
create trigger notify_marks after insert or update of published_at on public.assignment_evaluations
  for each row execute function app.notify_marks();

create function app.notify_exam() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_users uuid[];
begin
  v_users := app.family_accounts(app.batch_enrollments(array(select batch_id from public.exam_batches where exam_id = new.id)));
  if new.status = 'published' and old.status = 'draft' then
    perform app.notify(new.institute_id, v_users, 'exam', 'New exam: ' || new.title, null, '/exams/' || new.id, 'exam:' || new.id);
  elsif new.status = 'cancelled' and old.status = 'published' then
    perform app.notify(new.institute_id, v_users, 'exam', 'Exam cancelled: ' || new.title, null, '/exams/' || new.id,
      'exam-cancelled:' || new.id);
  elsif new.status = 'published' and new.closes_at <> old.closes_at then
    perform app.notify(new.institute_id, v_users, 'exam', 'More time for ' || new.title, null, '/exams/' || new.id,
      'exam-extended:' || new.id || ':' || extract(epoch from new.closes_at)::bigint);
  end if;
  return null;
end $$;
create trigger notify_exam after update of status, closes_at on public.exams
  for each row execute function app.notify_exam();

create function app.notify_result() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform app.notify(new.institute_id, app.family_accounts(array[new.enrollment_id]), 'result',
    'Result published: ' || (select title from public.exams where id = new.exam_id), null, '/results', 'result:' || new.id);
  return null;
end $$;
create trigger notify_result after insert on public.exam_results
  for each row execute function app.notify_result();

create function app.notify_invoice() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform app.notify(new.institute_id, app.family_accounts(array[new.enrollment_id]), 'fee',
    'New invoice ' || new.invoice_no, null, '/fees/' || new.id, 'invoice:' || new.id);
  return null;
end $$;
create trigger notify_invoice after insert on public.student_invoices
  for each row execute function app.notify_invoice();

-- Three days before the due date, and one and seven days after it. Running it again
-- on the same day, or after a missed day, sends nothing twice.
create function app.send_fee_reminders()
returns void language plpgsql security definer set search_path = '' as $$
declare v record;
begin
  for v in
    select b.*, i.enrollment_id, i.invoice_no, i.currency, b.due_on - app.today(b.institute_id) as days
    from public.installment_balances b join public.student_invoices i on i.id = b.invoice_id
    where b.outstanding > 0 and b.due_on between app.today(b.institute_id) - 10 and app.today(b.institute_id) + 3
  loop
    if v.days >= 0 then
      perform app.notify(v.institute_id, app.family_accounts(array[v.enrollment_id]), 'fee',
        format('%s %s is due on %s', v.currency, v.outstanding, to_char(v.due_on, 'DD Mon YYYY')), 'Invoice ' || v.invoice_no,
        '/fees/' || v.invoice_id, 'fee-due:' || v.installment_id);
    else
      perform app.notify(v.institute_id, app.family_accounts(array[v.enrollment_id]), 'fee',
        format('%s %s is overdue since %s', v.currency, v.outstanding, to_char(v.due_on, 'DD Mon YYYY')), 'Invoice ' || v.invoice_no,
        '/fees/' || v.invoice_id,
        'fee-overdue:' || v.installment_id || case when v.days <= -7 then ':2' else ':1' end);
    end if;
  end loop;
end $$;

grant execute on function app.my_announcements() to authenticated;
grant execute on function public.publish_announcement(uuid, text, text, text[], uuid[], date),
  public.withdraw_announcement(uuid) to authenticated;

alter publication supabase_realtime add table public.notifications;
-- 03:30 UTC is 09:00 in India.
select cron.schedule('fee-reminders', '30 3 * * *', 'select app.send_fee_reminders()');
select cron.schedule('old-notifications', '15 20 * * *',
  $$delete from public.notifications where created_at < now() - interval '180 days'$$);
