-- Helpdesk: a member asks the office for help, and the office answers and follows the ticket.
insert into public.permissions (key, description) values
  ('helpdesk.use', 'Open help tickets and follow the own ones'),
  ('helpdesk.manage', 'Answer and assign every help ticket');
insert into public.role_permissions (role_key, permission_key, scope) values
  ('administrator', 'helpdesk.use', 'own'), ('branch_manager', 'helpdesk.use', 'own'),
  ('admission_staff', 'helpdesk.use', 'own'), ('receptionist', 'helpdesk.use', 'own'),
  ('accountant', 'helpdesk.use', 'own'), ('teacher', 'helpdesk.use', 'own'),
  ('librarian', 'helpdesk.use', 'own'), ('student', 'helpdesk.use', 'own'),
  ('parent', 'helpdesk.use', 'own'),
  ('administrator', 'helpdesk.manage', 'institute'), ('receptionist', 'helpdesk.manage', 'institute');

alter table public.notifications drop constraint notifications_kind_check, add constraint notifications_kind_check
  check (kind in ('announcement', 'attendance', 'assignment', 'exam', 'result', 'fee', 'discussion', 'helpdesk'));
alter table public.notification_preferences drop constraint notification_preferences_kind_check,
  add constraint notification_preferences_kind_check
  check (kind in ('announcement', 'attendance', 'assignment', 'exam', 'result', 'fee', 'discussion', 'helpdesk'));

create table public.help_tickets (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null references public.institutes (id) on delete restrict,
  ticket_no text not null,
  category text not null check (category in ('fees', 'admission', 'classes', 'exams', 'login', 'other')),
  title text not null check (length(trim(title)) between 1 and 150),
  body text not null check (length(trim(body)) between 1 and 5000),
  status text not null default 'open' check (status in ('open', 'in_progress', 'solved')),
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high')),
  author_id uuid references public.profiles (id) on delete set null,
  author_name text not null,
  assigned_to uuid references public.profiles (id) on delete set null,
  assigned_name text,
  last_reply_at timestamptz not null default now(),
  solved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (institute_id, id),
  unique (institute_id, ticket_no)
);
create index on public.help_tickets (institute_id, status, last_reply_at desc);
create index on public.help_tickets (author_id);

create table public.help_replies (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  ticket_id uuid not null,
  body text not null check (length(trim(body)) between 1 and 5000),
  author_id uuid references public.profiles (id) on delete set null,
  author_name text not null,
  is_office boolean not null,
  -- A note that only the office reads.
  is_internal boolean not null default false,
  created_at timestamptz not null default now(),
  foreign key (institute_id, ticket_id) references public.help_tickets (institute_id, id)
);
create index on public.help_replies (ticket_id, created_at);
create trigger append_only before update of body, is_internal or delete on public.help_replies
  for each row execute function app.refuse_change();

select app.setup_table('help_tickets', true);
select app.setup_table('help_replies');

create policy "Read tickets" on public.help_tickets for select to authenticated
  using (institute_id = any ((select app.granted('helpdesk.manage'))::uuid[])
    or (author_id = (select auth.uid()) and institute_id = any ((select app.member_institutes())::uuid[])));
create policy "Read replies" on public.help_replies for select to authenticated
  using (institute_id = any ((select app.granted('helpdesk.manage'))::uuid[])
    or (not is_internal and ticket_id in (select t.id from public.help_tickets t)));
grant select on public.help_tickets, public.help_replies to authenticated;

-- The accounts that answer tickets.
create function app.helpdesk_accounts(p_institute uuid)
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct m.user_id), '{}') from public.institute_memberships m
  join public.membership_roles r on r.membership_id = m.id
  join public.role_permissions p on p.role_key = r.role_key and p.permission_key = 'helpdesk.manage'
  where m.institute_id = p_institute and m.status = 'active'
$$;

create function public.open_ticket(p_institute_id uuid, p_category text, p_title text, p_body text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_year text := app.financial_year(app.today(p_institute_id));
  t public.help_tickets;
begin
  if not coalesce(p_institute_id = any (app.granted('helpdesk.use', 'own')), false) then
    perform app.fail('not_permitted');
  end if;
  if (select count(*) from public.help_tickets where author_id = auth.uid() and created_at > now() - interval '1 day') >= 20 then
    perform app.fail('limit_exceeded', 'You opened 20 tickets today. Write in one of them.');
  end if;
  insert into public.help_tickets (institute_id, ticket_no, category, title, body, author_id, author_name)
    values (p_institute_id, 'HD/' || v_year || '/' || lpad(app.next_number(p_institute_id, 'ticket', v_year)::text, 5, '0'),
      p_category, trim(p_title), trim(p_body), auth.uid(), app.my_name()) returning * into t;
  perform app.notify(t.institute_id, array_remove(app.helpdesk_accounts(t.institute_id), auth.uid()), 'helpdesk',
    'New help ticket', t.title, '/helpdesk/' || t.id, 'ticket:' || t.id);
  return t.id;
exception when check_violation or not_null_violation then
  perform app.fail('invalid_input', 'Choose a category and write a title and text');
end $$;

create function public.reply_to_ticket(p_ticket_id uuid, p_body text, p_is_internal boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare
  t public.help_tickets;
  v_is_office boolean;
  v_id uuid;
begin
  select * into t from public.help_tickets where id = p_ticket_id for update;
  v_is_office := coalesce(app.has(t.institute_id, 'helpdesk.manage'), false);
  if t.id is null or not (v_is_office or (t.author_id = auth.uid() and t.institute_id = any (app.member_institutes()))) then
    perform app.fail('not_found');
  end if;
  if p_is_internal and not v_is_office then
    perform app.fail('not_permitted');
  end if;
  insert into public.help_replies (institute_id, ticket_id, body, author_id, author_name, is_office, is_internal)
    values (t.institute_id, t.id, trim(p_body), auth.uid(), app.my_name(), v_is_office and t.author_id is distinct from auth.uid(),
      coalesce(p_is_internal, false)) returning id into v_id;
  if p_is_internal then
    return;
  end if;
  -- An answer of the office starts the work. A new question of the author opens a solved ticket again.
  update public.help_tickets set last_reply_at = now(),
    status = case when t.author_id is distinct from auth.uid() then case when status = 'open' then 'in_progress' else status end
      when status = 'solved' then 'open' else status end,
    solved_at = case when t.author_id = auth.uid() then null else solved_at end where id = t.id;
  perform app.notify(t.institute_id, array_remove(case when t.author_id is distinct from auth.uid() then array[t.author_id]
      when t.assigned_to is not null then array[t.assigned_to] else app.helpdesk_accounts(t.institute_id) end, auth.uid()),
    'helpdesk', 'Reply to ticket ' || t.ticket_no, t.title, '/helpdesk/' || t.id, 'ticket-reply:' || v_id);
exception when check_violation or not_null_violation then
  perform app.fail('invalid_input', 'Write a text');
end $$;

create function public.update_ticket(p_ticket_id uuid, p_status text, p_priority text, p_assigned_to uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare t public.help_tickets;
begin
  select * into t from public.help_tickets where id = p_ticket_id for update;
  if t.id is null or not app.has(t.institute_id, 'helpdesk.manage') then
    perform app.fail('not_found');
  end if;
  if p_assigned_to is not null and not p_assigned_to = any (app.helpdesk_accounts(t.institute_id)) then
    perform app.fail('invalid_input', 'This person does not answer tickets');
  end if;
  update public.help_tickets set status = p_status, priority = p_priority, assigned_to = p_assigned_to,
    assigned_name = (select full_name from public.profiles where id = p_assigned_to),
    solved_at = case when p_status = 'solved' then coalesce(solved_at, now()) end where id = t.id;
  if p_status = 'solved' and t.status <> 'solved' then
    perform app.notify(t.institute_id, array_remove(array[t.author_id], auth.uid()), 'helpdesk', 'Ticket solved',
      t.title, '/helpdesk/' || t.id, 'ticket-solved:' || t.id || clock_timestamp());
  end if;
  if p_assigned_to is distinct from t.assigned_to and p_assigned_to is not null then
    perform app.notify(t.institute_id, array_remove(array[p_assigned_to], auth.uid()), 'helpdesk', 'Ticket for you',
      t.title, '/helpdesk/' || t.id, 'ticket-assigned:' || t.id || clock_timestamp());
  end if;
exception when check_violation or not_null_violation then
  perform app.fail('invalid_input');
end $$;

-- The author closes the own ticket when the problem is gone.
create function public.solve_own_ticket(p_ticket_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.help_tickets set status = 'solved', solved_at = now()
    where id = p_ticket_id and author_id = auth.uid() and status <> 'solved' and institute_id = any (app.member_institutes());
  if not found then
    perform app.fail('not_found');
  end if;
end $$;

-- Who a ticket can be given to.
create function public.list_helpdesk_staff(p_institute_id uuid)
returns table (user_id uuid, full_name text) language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.require(p_institute_id, 'helpdesk.manage');
  return query select p.id, p.full_name from public.profiles p where p.id = any (app.helpdesk_accounts(p_institute_id)) order by 2;
end $$;

revoke execute on function app.helpdesk_accounts(uuid), public.open_ticket(uuid, text, text, text),
  public.reply_to_ticket(uuid, text, boolean), public.update_ticket(uuid, text, text, uuid), public.solve_own_ticket(uuid),
  public.list_helpdesk_staff(uuid) from public, anon;
grant execute on function public.open_ticket(uuid, text, text, text), public.reply_to_ticket(uuid, text, boolean),
  public.update_ticket(uuid, text, text, uuid), public.solve_own_ticket(uuid), public.list_helpdesk_staff(uuid) to authenticated;
