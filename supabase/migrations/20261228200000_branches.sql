-- Branches and departments. They describe the institute; they do not limit who may see what.
create table public.branches (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null references public.institutes (id) on delete restrict,
  code text not null check (length(trim(code)) between 1 and 30),
  name text not null check (length(trim(name)) between 1 and 150),
  phone text check (length(phone) <= 40),
  address text check (length(address) <= 500),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (institute_id, id),
  unique (institute_id, code)
);

create table public.departments (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null references public.institutes (id) on delete restrict,
  code text not null check (length(trim(code)) between 1 and 30),
  name text not null check (length(trim(name)) between 1 and 150),
  head_staff_id uuid,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (institute_id, id),
  unique (institute_id, code),
  foreign key (institute_id, head_staff_id) references public.staff_profiles (institute_id, id)
);

select app.setup_table('branches', true);
select app.setup_table('departments', true);
create policy "Members read branches" on public.branches for select to authenticated
  using (institute_id = any ((select app.member_institutes())::uuid[]));
create policy "Members read departments" on public.departments for select to authenticated
  using (institute_id = any ((select app.member_institutes())::uuid[]));
select app.manage_policy('branches', 'institute.manage', 'code, name, phone, address, archived_at');
select app.manage_policy('departments', 'institute.manage', 'code, name, head_staff_id, archived_at');

alter table public.batches add column branch_id uuid,
  add foreign key (institute_id, branch_id) references public.branches (institute_id, id);
create index on public.batches (institute_id, branch_id);
grant insert (branch_id), update (branch_id) on public.batches to authenticated;

alter table public.courses add column department_id uuid,
  add foreign key (institute_id, department_id) references public.departments (institute_id, id);
create index on public.courses (institute_id, department_id);
grant insert (department_id), update (department_id) on public.courses to authenticated;

alter table public.staff_profiles add column branch_id uuid, add column department_id uuid,
  add foreign key (institute_id, branch_id) references public.branches (institute_id, id),
  add foreign key (institute_id, department_id) references public.departments (institute_id, id);
create index on public.staff_profiles (institute_id, branch_id);
create index on public.staff_profiles (institute_id, department_id);

-- The new values have defaults, so a call without them still works.
drop function public.save_staff(uuid, text, text, date, date, text);
create function public.save_staff(p_membership_id uuid, p_employee_no text, p_designation text,
  p_joined_on date, p_left_on date, p_employment_status text,
  p_branch_id uuid default null, p_department_id uuid default null)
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
    (institute_id, user_id, employee_no, designation, joined_on, left_on, employment_status, branch_id, department_id)
  values (v_member.institute_id, v_member.user_id, trim(p_employee_no), nullif(trim(p_designation), ''),
    p_joined_on, p_left_on, p_employment_status, p_branch_id, p_department_id)
  on conflict (institute_id, user_id) do update set employee_no = excluded.employee_no,
    designation = excluded.designation, joined_on = excluded.joined_on, left_on = excluded.left_on,
    employment_status = excluded.employment_status, branch_id = excluded.branch_id,
    department_id = excluded.department_id
  returning s.id into v_id;
  if p_employment_status = 'left' and v_member.status = 'active' then
    perform public.set_member_status(p_membership_id, 'disabled');
  end if;
  return v_id;
exception
  when unique_violation then
    perform app.fail('duplicate', 'Employee number is in use');
  when foreign_key_violation then
    perform app.fail('invalid_input', 'Choose a branch and department of this institute');
end $$;
grant execute on function public.save_staff(uuid, text, text, date, date, text, uuid, uuid) to authenticated;

-- One row for each branch, and one for batches without a branch.
create function public.report_branches(p_institute_id uuid, p_from date, p_to date)
returns table (branch_name text, batches bigint, students bigint, collected numeric, outstanding numeric)
language sql stable set search_path = '' as $$
  select coalesce(r.name, 'No branch'), count(*), coalesce(sum(e.students), 0)::bigint,
    coalesce(sum(p.amount), 0), coalesce(sum(d.balance), 0)
  from public.batches b
  left join public.branches r on r.id = b.branch_id
  left join (select batch_id, count(*) as students from public.enrollments
    where institute_id = p_institute_id and status = 'active' group by batch_id) e on e.batch_id = b.id
  left join (select n.batch_id, sum(y.amount) as amount from public.payments y
    join public.student_invoices i on i.id = y.invoice_id join public.enrollments n on n.id = i.enrollment_id
    where y.institute_id = p_institute_id and y.status = 'recorded' and y.paid_on between p_from and p_to
    group by n.batch_id) p on p.batch_id = b.id
  left join (select batch_id, sum(balance) as balance from public.invoice_balances
    where institute_id = p_institute_id group by batch_id) d on d.batch_id = b.id
  where b.institute_id = p_institute_id and (select app.has(p_institute_id, 'reports.finance'))
  group by r.id, r.name order by r.name nulls last
$$;
grant execute on function public.report_branches(uuid, date, date) to authenticated;
