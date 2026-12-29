-- Pay terms and monthly payslips. EduMame calculates and records; it does not send money.
insert into public.permissions (key, description) values
  ('payroll.manage', 'Set pay terms, prepare payslips and record that they were paid'),
  ('payroll.approve', 'Approve payslips and reopen approved ones'),
  ('payslips.read', 'View own approved payslips');
insert into public.role_permissions (role_key, permission_key, scope) values
  ('administrator', 'payroll.manage', 'institute'), ('administrator', 'payroll.approve', 'institute'),
  ('accountant', 'payroll.manage', 'institute'),
  ('administrator', 'payslips.read', 'own'), ('branch_manager', 'payslips.read', 'own'),
  ('admission_staff', 'payslips.read', 'own'), ('receptionist', 'payslips.read', 'own'),
  ('accountant', 'payslips.read', 'own'), ('teacher', 'payslips.read', 'own'), ('librarian', 'payslips.read', 'own');

-- The newest row that starts in or before a month applies to the whole month.
create table public.pay_terms (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  staff_id uuid not null,
  effective_from date not null check (extract(day from effective_from) = 1),
  monthly_salary numeric(12, 2) not null default 0 check (monthly_salary >= 0),
  lecture_rate numeric(12, 2) not null default 0 check (lecture_rate >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (staff_id, effective_from),
  foreign key (institute_id, staff_id) references public.staff_profiles (institute_id, id)
);
create index on public.pay_terms (institute_id, staff_id);

create table public.payslips (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  staff_id uuid not null,
  month date not null check (extract(day from month) = 1),
  payslip_no text,
  monthly_salary numeric(12, 2) not null,
  month_days int not null,
  employed_days int not null,
  unpaid_days numeric(4, 1) not null,
  salary_pay numeric(12, 2) not null,
  lecture_rate numeric(12, 2) not null,
  lecture_count int not null check (lecture_count between 0 and 1000),
  -- True after someone typed the number. Preparing again then keeps it.
  is_lecture_count_manual boolean not null default false,
  lecture_pay numeric(12, 2) generated always as (lecture_rate * lecture_count) stored,
  allowance numeric(12, 2) not null default 0 check (allowance >= 0),
  provident_fund numeric(12, 2) not null default 0 check (provident_fund >= 0),
  tax numeric(12, 2) not null default 0 check (tax >= 0),
  other_deduction numeric(12, 2) not null default 0 check (other_deduction >= 0),
  note text check (length(note) <= 500),
  net_pay numeric(12, 2) generated always as
    (salary_pay + lecture_rate * lecture_count + allowance - provident_fund - tax - other_deduction) stored,
  currency text not null,
  status text not null default 'draft' check (status in ('draft', 'approved', 'paid')),
  -- Names as they were on the day of approval.
  snapshot jsonb,
  approved_by uuid references public.profiles (id) on delete set null,
  approved_at timestamptz,
  paid_on date,
  paid_method text check (paid_method in ('bank_transfer', 'cash', 'cheque', 'upi')),
  paid_reference text check (length(paid_reference) <= 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (staff_id, month),
  unique (institute_id, payslip_no),
  foreign key (institute_id, staff_id) references public.staff_profiles (institute_id, id),
  check (salary_pay + lecture_rate * lecture_count + allowance - provident_fund - tax - other_deduction >= 0),
  check ((status = 'paid') = (paid_on is not null)),
  check ((status = 'draft') = (approved_at is null))
);
create index on public.payslips (institute_id, month);

create function public.save_pay_terms(p_staff_id uuid, p_effective_from date, p_monthly_salary numeric, p_lecture_rate numeric)
returns void language plpgsql security definer set search_path = '' as $$
declare v_institute uuid;
begin
  select institute_id into v_institute from public.staff_profiles where id = p_staff_id;
  if v_institute is null or not app.has(v_institute, 'payroll.manage') then
    perform app.fail('not_found');
  end if;
  if p_effective_from is null or extract(day from p_effective_from) <> 1 then
    perform app.fail('invalid_input', 'Pay terms start on the first day of a month');
  end if;
  if coalesce(p_monthly_salary, 0) + coalesce(p_lecture_rate, 0) <= 0 then
    perform app.fail('invalid_input', 'Enter a monthly salary, a rate for each lecture, or both');
  end if;
  if exists (select 1 from public.payslips where staff_id = p_staff_id and month >= p_effective_from and status <> 'draft') then
    perform app.fail('invalid_state', 'A payslip from this month on is already approved. Choose a later month.');
  end if;
  insert into public.pay_terms (institute_id, staff_id, effective_from, monthly_salary, lecture_rate)
    values (v_institute, p_staff_id, p_effective_from, coalesce(p_monthly_salary, 0), coalesce(p_lecture_rate, 0))
    on conflict (staff_id, effective_from) do update
      set monthly_salary = excluded.monthly_salary, lecture_rate = excluded.lecture_rate;
exception when check_violation then
  perform app.fail('invalid_input', 'Amounts cannot be negative');
end $$;

-- Absent days, half days and approved unpaid leave. A person who came to work on a leave day is paid for it.
create function app.unpaid_days(p_staff uuid, p_from date, p_to date)
returns numeric language sql stable security definer set search_path = '' as $$
  select coalesce(sum(case
    when a.status = 'absent' then 1 when a.status = 'half_day' then 0.5 when a.status = 'present' then 0
    when exists (select 1 from public.staff_leave_requests l where l.staff_id = p_staff and l.status = 'approved'
      and l.kind = 'unpaid' and d.day::date between l.starts_on and l.ends_on) then 1
    else 0 end), 0)
  from generate_series(p_from, p_to, interval '1 day') d(day)
  left join public.staff_attendance a on a.staff_id = p_staff and a.held_on = d.day::date
$$;

-- Classes with submitted attendance in the person's own allocation. When two teachers share a subject, the one who took
-- the attendance is paid.
create function app.lectures_taken(p_staff uuid, p_from date, p_to date)
returns int language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.attendance_sessions s
  where s.status = 'submitted' and s.held_on between p_from and p_to
    and exists (select 1 from public.teacher_assignments t where t.staff_id = p_staff and t.batch_id = s.batch_id
      and t.subject_id = s.subject_id and s.held_on between t.starts_on and coalesce(t.ends_on, 'infinity'))
    and (s.taken_by is not distinct from (select user_id from public.staff_profiles where id = p_staff)
      or not exists (select 1 from public.teacher_assignments o where o.staff_id <> p_staff and o.batch_id = s.batch_id
        and o.subject_id = s.subject_id and s.held_on between o.starts_on and coalesce(o.ends_on, 'infinity')))
$$;

-- Makes or refreshes the drafts of a month. Amounts that someone typed stay. Approved payslips never change.
create function public.prepare_payroll(p_institute_id uuid, p_month date)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_last date;
  v_count int;
begin
  perform app.require(p_institute_id, 'payroll.manage');
  if p_month is null or extract(day from p_month) <> 1 or p_month > app.today(p_institute_id) then
    perform app.fail('invalid_input', 'Choose this month or an earlier one');
  end if;
  v_last := (p_month + interval '1 month - 1 day')::date;
  insert into public.payslips as p (institute_id, staff_id, month, monthly_salary, month_days, employed_days, unpaid_days,
      salary_pay, lecture_rate, lecture_count, currency)
    select s.institute_id, s.id, p_month, t.monthly_salary, v_last - p_month + 1, w.employed, w.unpaid,
      round(t.monthly_salary * greatest(w.employed - w.unpaid, 0) / (v_last - p_month + 1), 2), t.lecture_rate,
      app.lectures_taken(s.id, r.starts, r.ends), i.currency
    from public.staff_profiles s
    join public.institute_settings i on i.institute_id = s.institute_id
    cross join lateral (select greatest(p_month, coalesce(s.joined_on, p_month)) as starts,
      least(v_last, coalesce(s.left_on, v_last)) as ends) r
    cross join lateral (select r.ends - r.starts + 1 as employed, app.unpaid_days(s.id, r.starts, r.ends) as unpaid) w
    cross join lateral (select monthly_salary, lecture_rate from public.pay_terms t
      where t.staff_id = s.id and t.effective_from <= p_month order by t.effective_from desc limit 1) t
    where s.institute_id = p_institute_id and r.ends >= r.starts
      and (s.employment_status = 'active' or s.left_on >= p_month)
    on conflict (staff_id, month) do update set monthly_salary = excluded.monthly_salary,
      month_days = excluded.month_days, employed_days = excluded.employed_days, unpaid_days = excluded.unpaid_days,
      salary_pay = excluded.salary_pay, lecture_rate = excluded.lecture_rate, currency = excluded.currency,
      lecture_count = case when p.is_lecture_count_manual then p.lecture_count else excluded.lecture_count end
      where p.status = 'draft';
  get diagnostics v_count = row_count;
  return v_count;
exception when check_violation then
  perform app.fail('invalid_state', 'The deductions of a draft are now higher than the pay. Lower them and prepare again.');
end $$;

create function public.save_payslip(p_payslip_id uuid, p_lecture_count int, p_allowance numeric, p_provident_fund numeric,
  p_tax numeric, p_other_deduction numeric, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.payslips;
begin
  select * into v from public.payslips where id = p_payslip_id for update;
  if not found or not app.has(v.institute_id, 'payroll.manage') then
    perform app.fail('not_found');
  end if;
  if v.status <> 'draft' then
    perform app.fail('invalid_state', 'Only a draft can be changed');
  end if;
  if (coalesce(p_allowance, 0) > 0 or coalesce(p_other_deduction, 0) > 0) and length(trim(coalesce(p_note, ''))) < 3 then
    perform app.fail('invalid_input', 'Say in the note what the addition or deduction is for');
  end if;
  update public.payslips set lecture_count = coalesce(p_lecture_count, lecture_count),
    is_lecture_count_manual = is_lecture_count_manual or coalesce(p_lecture_count, v.lecture_count) <> v.lecture_count,
    allowance = coalesce(p_allowance, 0), provident_fund = coalesce(p_provident_fund, 0), tax = coalesce(p_tax, 0),
    other_deduction = coalesce(p_other_deduction, 0), note = nullif(trim(coalesce(p_note, '')), '')
    where id = v.id;
exception when check_violation then
  perform app.fail('invalid_input', 'The deductions are higher than the pay, or a number is not allowed');
end $$;

create function public.approve_payslip(p_payslip_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v public.payslips;
  v_user uuid;
  v_year text;
begin
  select * into v from public.payslips where id = p_payslip_id for update;
  if not found or not app.has(v.institute_id, 'payroll.approve') then
    perform app.fail('not_found');
  end if;
  if v.status <> 'draft' then
    perform app.fail('invalid_state', 'This payslip is already approved');
  end if;
  select user_id into v_user from public.staff_profiles where id = v.staff_id;
  if v_user = auth.uid() and cardinality(app.administrators(v.institute_id)) > 1 then
    perform app.fail('not_permitted', 'Another administrator approves your own payslip');
  end if;
  v_year := app.financial_year(v.month);
  update public.payslips set status = 'approved', approved_by = auth.uid(), approved_at = now(),
    payslip_no = coalesce(payslip_no, format('PAY/%s/%s', v_year,
      lpad(app.next_number(v.institute_id, 'payslip', v_year)::text, 5, '0'))),
    snapshot = (select jsonb_build_object(
        'institute', jsonb_build_object('name', i.name, 'address', t.address, 'phone', t.phone, 'email', t.email),
        'staff', jsonb_build_object('name', p.full_name, 'employee_no', s.employee_no, 'designation', s.designation))
      from public.staff_profiles s join public.profiles p on p.id = s.user_id
      join public.institutes i on i.id = s.institute_id join public.institute_settings t on t.institute_id = i.id
      where s.id = v.staff_id)
    where id = v.id;
  perform app.notify(v.institute_id, array[v_user], 'announcement', 'Payslip ready', to_char(v.month, 'FMMonth YYYY'),
    '/payslips', 'payslip:' || v.id || ':' || extract(epoch from clock_timestamp()));
end $$;

create function public.reopen_payslip(p_payslip_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.payslips;
begin
  select * into v from public.payslips where id = p_payslip_id for update;
  if not found or not app.has(v.institute_id, 'payroll.approve') then
    perform app.fail('not_found');
  end if;
  if v.status <> 'approved' then
    perform app.fail('invalid_state', 'Only an approved payslip that is not paid can be reopened');
  end if;
  update public.payslips set status = 'draft', approved_by = null, approved_at = null, snapshot = null where id = v.id;
end $$;

create function public.record_payslip_payment(p_payslip_id uuid, p_paid_on date, p_method text, p_reference text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.payslips;
begin
  select * into v from public.payslips where id = p_payslip_id for update;
  if not found or not app.has(v.institute_id, 'payroll.manage') then
    perform app.fail('not_found');
  end if;
  if v.status <> 'approved' then
    perform app.fail('invalid_state', 'An administrator must approve the payslip first, and it can be paid once');
  end if;
  if p_paid_on is null or p_method is null or p_paid_on > app.today(v.institute_id) or p_paid_on < v.month then
    perform app.fail('invalid_input', 'Choose the day of the payment, not in the future');
  end if;
  update public.payslips set status = 'paid', paid_on = p_paid_on, paid_method = p_method,
    paid_reference = nullif(trim(coalesce(p_reference, '')), '') where id = v.id;
exception when check_violation then
  perform app.fail('invalid_input', 'Choose a method from the list');
end $$;

select app.setup_table('pay_terms', true);
select app.setup_table('payslips', true);
create policy "Read pay terms" on public.pay_terms for select to authenticated
  using (institute_id = any ((select app.granted('payroll.manage'))::uuid[]));
create policy "Read payslips" on public.payslips for select to authenticated
  using (institute_id = any ((select app.granted('payroll.manage'))::uuid[])
    or (status <> 'draft' and staff_id = any ((select app.own_staff('payslips.read'))::uuid[])));
grant select on public.pay_terms, public.payslips to authenticated;
-- Payroll needs the names of staff, which accountants could not read so far.
create function public.list_payroll_staff(p_institute_id uuid)
returns table (staff_id uuid, full_name text, employee_no text, designation text, employment_status text)
language sql stable security definer set search_path = '' as $$
  select s.id, coalesce(nullif(p.full_name, ''), p.email), s.employee_no, s.designation, s.employment_status
  from public.staff_profiles s join public.profiles p on p.id = s.user_id
  where s.institute_id = p_institute_id and app.has(p_institute_id, 'payroll.manage') order by 2
$$;
revoke execute on function app.unpaid_days(uuid, date, date), app.lectures_taken(uuid, date, date),
  public.save_pay_terms(uuid, date, numeric, numeric), public.prepare_payroll(uuid, date),
  public.save_payslip(uuid, int, numeric, numeric, numeric, numeric, text), public.approve_payslip(uuid),
  public.reopen_payslip(uuid), public.record_payslip_payment(uuid, date, text, text), public.list_payroll_staff(uuid)
  from public, anon;
grant execute on function public.save_pay_terms(uuid, date, numeric, numeric), public.prepare_payroll(uuid, date),
  public.save_payslip(uuid, int, numeric, numeric, numeric, numeric, text), public.approve_payslip(uuid),
  public.reopen_payslip(uuid), public.record_payslip_payment(uuid, date, text, text), public.list_payroll_staff(uuid)
  to authenticated;
