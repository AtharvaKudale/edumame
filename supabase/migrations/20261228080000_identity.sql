-- Identity, institutes, roles, permissions, staff and audit log.

create schema if not exists app;
comment on schema app is 'Private helpers for policies and functions. Not exposed by the API.';
revoke all on schema app from public;
grant usage on schema app to authenticated, service_role;

create extension if not exists btree_gist with schema extensions;

alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
alter default privileges revoke execute on functions from public;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.institutes (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 200),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  status text not null default 'active' check (status in ('active', 'suspended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.institute_settings (
  institute_id uuid primary key references public.institutes (id) on delete restrict,
  email text,
  phone text,
  address text,
  website text check (website is null or website ~ '^https://'),
  logo_path text,
  time_zone text not null default 'Asia/Kolkata',
  currency text not null default 'INR' check (currency ~ '^[A-Z]{3}$'),
  attendance_edit_hours integer not null default 24 check (attendance_edit_hours between 0 and 720),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete restrict,
  full_name text not null default '' check (length(full_name) <= 200),
  email text,
  phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.roles (
  key text primary key,
  name text not null
);

create table public.permissions (
  key text primary key,
  description text not null
);

create table public.role_permissions (
  role_key text not null references public.roles (key),
  permission_key text not null references public.permissions (key),
  scope text not null check (scope in ('institute', 'assigned', 'own', 'linked')),
  primary key (role_key, permission_key)
);

create table public.institute_memberships (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null references public.institutes (id) on delete restrict,
  user_id uuid not null references public.profiles (id) on delete restrict,
  status text not null default 'active' check (status in ('active', 'disabled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (institute_id, user_id),
  unique (institute_id, id)
);
create index on public.institute_memberships (user_id);

create table public.membership_roles (
  institute_id uuid not null,
  membership_id uuid not null,
  role_key text not null references public.roles (key),
  granted_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  primary key (membership_id, role_key),
  foreign key (institute_id, membership_id)
    references public.institute_memberships (institute_id, id) on delete cascade
);
create index on public.membership_roles (institute_id, role_key);

create table public.staff_profiles (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null references public.institutes (id) on delete restrict,
  user_id uuid not null,
  employee_no text not null check (length(trim(employee_no)) between 1 and 40),
  designation text,
  joined_on date,
  left_on date,
  employment_status text not null default 'active' check (employment_status in ('active', 'left')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (institute_id, id),
  unique (institute_id, employee_no),
  unique (institute_id, user_id),
  foreign key (institute_id, user_id) references public.institute_memberships (institute_id, user_id),
  check (left_on is null or joined_on is null or left_on >= joined_on)
);

create table public.audit_logs (
  id bigint generated always as identity primary key,
  institute_id uuid references public.institutes (id) on delete restrict,
  actor_id uuid references public.profiles (id),
  action text not null,
  entity_type text not null,
  entity_id text,
  before jsonb,
  after jsonb,
  occurred_at timestamptz not null default now()
);
create index on public.audit_logs (institute_id, occurred_at desc);

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

create function app.touch_updated_at() returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- Institutes where the caller holds a permission at exactly this scope.
-- Policies call it as (select ...), so it runs once per statement, not per row.
create function app.granted(p_permission text, p_scope text default 'institute')
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct m.institute_id), '{}')
  from public.institute_memberships m
  join public.institutes i on i.id = m.institute_id and i.status = 'active'
  join public.membership_roles mr on mr.membership_id = m.id
  join public.role_permissions rp on rp.role_key = mr.role_key
  where m.user_id = (select auth.uid())
    and m.status = 'active'
    and rp.permission_key = p_permission
    and rp.scope = p_scope
$$;

create function app.member_institutes()
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(m.institute_id), '{}')
  from public.institute_memberships m
  join public.institutes i on i.id = m.institute_id and i.status = 'active'
  where m.user_id = (select auth.uid()) and m.status = 'active'
$$;

create function app.has(p_institute uuid, p_permission text, p_scope text default 'institute')
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(p_institute = any ((select app.granted(p_permission, p_scope))::uuid[]), false)
$$;

-- Raises one of the codes documented in docs/API_CONTRACTS.md.
create function app.fail(p_code text, p_detail text default null)
returns void language plpgsql set search_path = '' as $$
begin
  raise exception using message = p_code, detail = coalesce(p_detail, ''), errcode = 'P0001';
end $$;

create function app.require(p_institute uuid, p_permission text)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not app.has(p_institute, p_permission) then
    perform app.fail('not_permitted');
  end if;
end $$;

create function app.today(p_institute uuid)
returns date language sql stable security definer set search_path = '' as $$
  select (now() at time zone coalesce(
    (select time_zone from public.institute_settings where institute_id = p_institute), 'UTC'))::date
$$;

create function app.log(p_institute uuid, p_action text, p_type text, p_id text,
  p_before jsonb default null, p_after jsonb default null)
returns void language sql security definer set search_path = '' as $$
  insert into public.audit_logs (institute_id, actor_id, action, entity_type, entity_id, before, after)
  values (p_institute, (select auth.uid()), p_action, p_type, p_id, p_before, p_after)
$$;

-- Row trigger for tables whose every change must leave a trace.
create function app.audit_row() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_old jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  v_new jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  v_row jsonb := coalesce(v_new, v_old);
begin
  if tg_op = 'UPDATE' and v_old - 'updated_at' = v_new - 'updated_at' then
    return null;
  end if;
  perform app.log(
    coalesce(v_row ->> 'institute_id', case when tg_table_name = 'institutes' then v_row ->> 'id' end)::uuid,
    lower(tg_op), tg_table_name,
    coalesce(v_row ->> 'id', v_row ->> 'membership_id', v_row ->> 'institute_id'), v_old, v_new);
  return null;
end $$;

create function app.refuse_change() returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception using message = 'invalid_state', detail = 'This record is append-only.';
end $$;

create trigger audit_logs_append_only before update or delete on public.audit_logs
  for each row execute function app.refuse_change();

-- Adds the updated_at trigger, RLS and, on request, auditing to a table.
create function app.setup_table(p_table text, p_audit boolean default false)
returns void language plpgsql set search_path = '' as $$
begin
  execute format('alter table public.%I enable row level security', p_table);
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = p_table and column_name = 'updated_at') then
    execute format('create trigger touch before update on public.%I
      for each row execute function app.touch_updated_at()', p_table);
  end if;
  if p_audit then
    execute format('create trigger audit after insert or update or delete on public.%I
      for each row execute function app.audit_row()', p_table);
  end if;
end $$;

create function app.create_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, email)
  values (new.id, left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 200), new.email)
  on conflict (id) do update set email = excluded.email;
  return new;
end $$;
create trigger create_profile after insert or update of email on auth.users
  for each row execute function app.create_profile();

select app.setup_table('institutes', true);
select app.setup_table('institute_settings', true);
select app.setup_table('profiles');
select app.setup_table('roles');
select app.setup_table('permissions');
select app.setup_table('role_permissions');
select app.setup_table('institute_memberships', true);
select app.setup_table('membership_roles', true);
select app.setup_table('staff_profiles', true);
select app.setup_table('audit_logs');

-- ---------------------------------------------------------------------------
-- Policies
-- ---------------------------------------------------------------------------

create policy "Members read their institute" on public.institutes for select to authenticated
  using (id = any ((select app.member_institutes())::uuid[]));
create policy "Managers rename the institute" on public.institutes for update to authenticated
  using (id = any ((select app.granted('institute.manage'))::uuid[]))
  with check (id = any ((select app.granted('institute.manage'))::uuid[]));

create policy "Members read settings" on public.institute_settings for select to authenticated
  using (institute_id = any ((select app.member_institutes())::uuid[]));
create policy "Managers edit settings" on public.institute_settings for update to authenticated
  using (institute_id = any ((select app.granted('institute.manage'))::uuid[]))
  with check (institute_id = any ((select app.granted('institute.manage'))::uuid[]));

create policy "Read own profile" on public.profiles for select to authenticated
  using (id = (select auth.uid()));
create policy "User managers read member profiles" on public.profiles for select to authenticated
  using (exists (select 1 from public.institute_memberships m
    where m.user_id = profiles.id and m.institute_id = any ((select app.granted('users.read'))::uuid[])));
create policy "Edit own profile" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "Read roles" on public.roles for select to authenticated using (true);
create policy "Read permissions" on public.permissions for select to authenticated using (true);
create policy "Read role permissions" on public.role_permissions for select to authenticated using (true);

create policy "Read own membership" on public.institute_memberships for select to authenticated
  using (user_id = (select auth.uid()));
create policy "User managers read memberships" on public.institute_memberships for select to authenticated
  using (institute_id = any ((select app.granted('users.read'))::uuid[]));
create policy "Read own roles" on public.membership_roles for select to authenticated
  using (exists (select 1 from public.institute_memberships m
    where m.id = membership_id and m.user_id = (select auth.uid())));
create policy "User managers read roles" on public.membership_roles for select to authenticated
  using (institute_id = any ((select app.granted('users.read'))::uuid[]));

create policy "Read own staff profile" on public.staff_profiles for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Staff readers read staff" on public.staff_profiles for select to authenticated
  using (institute_id = any ((select app.granted('staff.read'))::uuid[]));

create policy "Auditors read the log" on public.audit_logs for select to authenticated
  using (institute_id = any ((select app.granted('audit.read'))::uuid[]));

grant select on public.institutes, public.institute_settings, public.profiles, public.roles,
  public.permissions, public.role_permissions, public.institute_memberships, public.membership_roles,
  public.staff_profiles, public.audit_logs to authenticated;
grant update (name) on public.institutes to authenticated;
grant update (email, phone, address, website, logo_path, time_zone, currency, attendance_edit_hours)
  on public.institute_settings to authenticated;
grant update (full_name, phone) on public.profiles to authenticated;

create function app.check_time_zone() returns trigger language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.time_zone) then
    perform app.fail('invalid_input', 'Unknown time zone');
  end if;
  return new;
end $$;
create trigger check_time_zone before insert or update of time_zone on public.institute_settings
  for each row execute function app.check_time_zone();

-- ---------------------------------------------------------------------------
-- Functions
-- ---------------------------------------------------------------------------

-- The signed-in user's institutes, roles and names, for the web and mobile shells.
create function public.get_my_context()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'user_id', p.id, 'full_name', p.full_name, 'email', p.email,
    'memberships', coalesce((
      select jsonb_agg(jsonb_build_object(
        'institute_id', i.id, 'institute_name', i.name, 'currency', s.currency, 'time_zone', s.time_zone,
        'today', app.today(i.id), 'logo_path', s.logo_path,
        'roles', (select coalesce(jsonb_agg(mr.role_key order by mr.role_key), '[]')
                  from public.membership_roles mr where mr.membership_id = m.id)) order by i.name)
      from public.institute_memberships m
      join public.institutes i on i.id = m.institute_id and i.status = 'active'
      join public.institute_settings s on s.institute_id = i.id
      where m.user_id = p.id and m.status = 'active'), '[]'))
  from public.profiles p where p.id = (select auth.uid())
$$;

create function app.other_active_admins(p_institute uuid, p_except uuid)
returns integer language sql stable security definer set search_path = '' as $$
  select count(*)::integer from public.institute_memberships m
  join public.membership_roles mr on mr.membership_id = m.id and mr.role_key = 'administrator'
  where m.institute_id = p_institute and m.status = 'active' and m.id <> p_except
$$;

create function public.set_member_roles(p_membership_id uuid, p_role_keys text[])
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_member public.institute_memberships;
begin
  select * into v_member from public.institute_memberships where id = p_membership_id;
  if not found or not app.has(v_member.institute_id, 'users.manage') then
    perform app.fail('not_found');
  end if;
  -- One lock per institute, so two administrators cannot demote each other at once.
  perform 1 from public.institutes where id = v_member.institute_id for update;
  if coalesce(cardinality(p_role_keys), 0) = 0
     or exists (select 1 from unnest(p_role_keys) k where k not in (select key from public.roles)) then
    perform app.fail('invalid_input', 'Choose at least one known role');
  end if;
  if not 'administrator' = any (p_role_keys)
     and exists (select 1 from public.membership_roles
                 where membership_id = p_membership_id and role_key = 'administrator')
     and app.other_active_admins(v_member.institute_id, p_membership_id) = 0 then
    perform app.fail('invalid_state', 'The institute needs one active administrator');
  end if;
  delete from public.membership_roles
    where membership_id = p_membership_id and role_key <> all (p_role_keys);
  insert into public.membership_roles (institute_id, membership_id, role_key, granted_by)
    select v_member.institute_id, p_membership_id, k, (select auth.uid()) from unnest(p_role_keys) k
    on conflict do nothing;
end $$;

create function public.set_member_status(p_membership_id uuid, p_status text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_member public.institute_memberships;
begin
  select * into v_member from public.institute_memberships where id = p_membership_id;
  if not found or not app.has(v_member.institute_id, 'users.manage') then
    perform app.fail('not_found');
  end if;
  if p_status is null or p_status not in ('active', 'disabled') then
    perform app.fail('invalid_input');
  end if;
  perform 1 from public.institutes where id = v_member.institute_id for update;
  if p_status = 'disabled'
     and exists (select 1 from public.membership_roles
                 where membership_id = p_membership_id and role_key = 'administrator')
     and app.other_active_admins(v_member.institute_id, p_membership_id) = 0 then
    perform app.fail('invalid_state', 'The institute needs one active administrator');
  end if;
  update public.institute_memberships set status = p_status where id = p_membership_id;
end $$;

-- Creates or edits a staff record. Marking someone as left disables their access.
create function public.save_staff(p_membership_id uuid, p_employee_no text, p_designation text,
  p_joined_on date, p_left_on date, p_employment_status text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_member public.institute_memberships;
  v_id uuid;
begin
  select * into v_member from public.institute_memberships where id = p_membership_id;
  if not found or not app.has(v_member.institute_id, 'staff.manage') then
    perform app.fail('not_found');
  end if;
  insert into public.staff_profiles as s
    (institute_id, user_id, employee_no, designation, joined_on, left_on, employment_status)
  values (v_member.institute_id, v_member.user_id, trim(p_employee_no), nullif(trim(p_designation), ''),
    p_joined_on, p_left_on, p_employment_status)
  on conflict (institute_id, user_id) do update set employee_no = excluded.employee_no,
    designation = excluded.designation, joined_on = excluded.joined_on, left_on = excluded.left_on,
    employment_status = excluded.employment_status
  returning s.id into v_id;
  if p_employment_status = 'left' and v_member.status = 'active' then
    perform public.set_member_status(p_membership_id, 'disabled');
  end if;
  return v_id;
exception when unique_violation then
  perform app.fail('duplicate', 'Employee number is in use');
end $$;

-- First institute and administrator. Only a database owner can run it.
create function app.bootstrap_institute(p_name text, p_slug text, p_admin_email text)
returns uuid language plpgsql set search_path = '' as $$
declare
  v_institute uuid;
  v_member uuid;
begin
  insert into public.institutes (name, slug) values (p_name, p_slug) returning id into v_institute;
  insert into public.institute_settings (institute_id) values (v_institute);
  insert into public.institute_memberships (institute_id, user_id)
    select v_institute, id from public.profiles where lower(email) = lower(p_admin_email)
    returning id into v_member;
  if v_member is null then
    perform app.fail('not_found', 'Create the user in Supabase Auth first');
  end if;
  insert into public.membership_roles (institute_id, membership_id, role_key)
    values (v_institute, v_member, 'administrator');
  return v_institute;
end $$;

grant execute on function app.granted(text, text), app.member_institutes(), app.has(uuid, text, text),
  app.today(uuid) to authenticated, service_role;
grant execute on function app.fail(text, text) to authenticated, service_role;
grant execute on function public.get_my_context(), public.set_member_roles(uuid, text[]),
  public.set_member_status(uuid, text),
  public.save_staff(uuid, text, text, date, date, text) to authenticated;
