-- Milestone 6: fee structures, invoices, payments, receipts and adjustments.
-- Paid, overdue and balance are always calculated from these rows, never stored.

create table public.fee_structures (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  name text not null check (length(trim(name)) between 1 and 120),
  course_id uuid not null,
  batch_id uuid,
  academic_year_id uuid not null,
  status text not null default 'draft' check (status in ('draft', 'active', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (institute_id, id),
  unique (academic_year_id, course_id, name),
  foreign key (institute_id, course_id) references public.courses (institute_id, id),
  foreign key (institute_id, academic_year_id) references public.academic_years (institute_id, id),
  foreign key (institute_id, batch_id) references public.batches (institute_id, id),
  foreign key (batch_id, course_id) references public.batches (id, course_id)
);
create index on public.fee_structures (institute_id, course_id);

create table public.fee_structure_items (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  fee_structure_id uuid not null,
  name text not null check (length(trim(name)) between 1 and 120),
  amount numeric(12, 2) not null check (amount > 0),
  created_at timestamptz not null default now(),
  unique (fee_structure_id, name),
  foreign key (institute_id, fee_structure_id) references public.fee_structures (institute_id, id)
);
create table public.fee_structure_terms (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  fee_structure_id uuid not null,
  due_on date not null,
  amount numeric(12, 2) not null check (amount > 0),
  created_at timestamptz not null default now(),
  unique (fee_structure_id, due_on),
  foreign key (institute_id, fee_structure_id) references public.fee_structures (institute_id, id)
);

create function app.lock_fee_structure() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.fee_structures
             where id = coalesce(new.fee_structure_id, old.fee_structure_id) and status <> 'draft') then
    perform app.fail('invalid_state', 'Only a draft fee structure can change');
  end if;
  return coalesce(new, old);
end $$;
create trigger lock_items before insert or update or delete on public.fee_structure_items
  for each row execute function app.lock_fee_structure();
create trigger lock_terms before insert or update or delete on public.fee_structure_terms
  for each row execute function app.lock_fee_structure();

create function public.set_fee_structure_status(p_fee_structure_id uuid, p_status text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v public.fee_structures;
  v_items numeric;
  v_terms numeric;
begin
  select * into v from public.fee_structures where id = p_fee_structure_id for update;
  if not found or not app.has(v.institute_id, 'fee_structures.manage') then
    perform app.fail('not_found');
  end if;
  if p_status = 'active' and v.status = 'draft' then
    select coalesce(sum(amount), 0) into v_items from public.fee_structure_items where fee_structure_id = v.id;
    select coalesce(sum(amount), 0) into v_terms from public.fee_structure_terms where fee_structure_id = v.id;
    if v_items = 0 then
      perform app.fail('invalid_state', 'Add at least one fee item');
    end if;
    if v_items <> v_terms then
      perform app.fail('invalid_state',
        format('The installments add up to %s, but the items to %s', v_terms, v_items));
    end if;
  elsif not (p_status = 'archived' and v.status in ('draft', 'active')) then
    perform app.fail('invalid_state');
  end if;
  update public.fee_structures set status = p_status where id = v.id;
end $$;

create table public.student_invoices (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  invoice_no text not null,
  enrollment_id uuid not null,
  fee_structure_id uuid not null,
  issued_on date not null,
  total_amount numeric(12, 2) not null check (total_amount > 0),
  currency text not null,
  status text not null default 'issued' check (status in ('issued', 'cancelled')),
  cancel_reason text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (institute_id, id),
  unique (institute_id, invoice_no),
  foreign key (institute_id, enrollment_id) references public.enrollments (institute_id, id),
  foreign key (institute_id, fee_structure_id) references public.fee_structures (institute_id, id),
  check ((status = 'cancelled') = (cancel_reason is not null))
);
create unique index student_invoices_once on public.student_invoices (enrollment_id, fee_structure_id)
  where status = 'issued';
create index on public.student_invoices (institute_id, issued_on);

create table public.invoice_items (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  invoice_id uuid not null,
  name text not null,
  amount numeric(12, 2) not null check (amount > 0),
  foreign key (institute_id, invoice_id) references public.student_invoices (institute_id, id)
);
create index on public.invoice_items (invoice_id);

create table public.fee_installments (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  invoice_id uuid not null,
  position smallint not null,
  due_on date not null,
  amount numeric(12, 2) not null check (amount > 0),
  unique (invoice_id, position),
  foreign key (institute_id, invoice_id) references public.student_invoices (institute_id, id)
);
create index on public.fee_installments (institute_id, due_on);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  invoice_id uuid not null,
  amount numeric(12, 2) not null check (amount > 0),
  method text not null check (method in ('cash', 'cheque', 'bank_transfer', 'upi', 'card')),
  reference_no text check (length(reference_no) <= 80),
  paid_on date not null,
  status text not null default 'recorded' check (status in ('recorded', 'voided')),
  idempotency_key uuid not null,
  recorded_by uuid references public.profiles (id) on delete set null,
  voided_by uuid references public.profiles (id) on delete set null,
  voided_at timestamptz,
  void_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (institute_id, id),
  unique (institute_id, idempotency_key),
  foreign key (institute_id, invoice_id) references public.student_invoices (institute_id, id),
  check (method = 'cash' or reference_no is not null),
  check ((status = 'voided') = (void_reason is not null))
);
create unique index payments_reference_once on public.payments (institute_id, method, lower(reference_no))
  where status = 'recorded' and method <> 'cash';
create index on public.payments (institute_id, paid_on);
create index on public.payments (invoice_id);

create table public.receipts (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  receipt_no text not null,
  payment_id uuid not null unique,
  issued_at timestamptz not null default now(),
  snapshot jsonb not null,
  unique (institute_id, id),
  unique (institute_id, receipt_no),
  foreign key (institute_id, payment_id) references public.payments (institute_id, id)
);
create trigger append_only before update or delete on public.receipts
  for each row execute function app.refuse_change();

create table public.fee_adjustments (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  invoice_id uuid not null,
  kind text not null check (kind in ('discount', 'scholarship', 'correction')),
  amount numeric(12, 2) not null check (amount > 0),
  reason text not null check (length(trim(reason)) between 3 and 500),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  requested_by uuid not null references public.profiles (id) on delete restrict,
  decided_by uuid references public.profiles (id) on delete restrict,
  decided_at timestamptz,
  decision_note text check (length(decision_note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (institute_id, id),
  foreign key (institute_id, invoice_id) references public.student_invoices (institute_id, id),
  constraint fee_adjustments_two_people check (decided_by is null or decided_by <> requested_by),
  check ((status = 'pending') = (decided_at is null))
);
create index on public.fee_adjustments (invoice_id);
create index on public.fee_adjustments (institute_id, status);

-- ---------------------------------------------------------------------------
-- Calculated balances
-- ---------------------------------------------------------------------------

-- Payments settle the oldest installment first. A discount reduces the last ones.
create view public.installment_balances with (security_invoker = true) as
with sums as (
  select i.id, i.institute_id, i.total_amount, app.today(i.institute_id) as today,
    i.total_amount - coalesce((select sum(a.amount) from public.fee_adjustments a
      where a.invoice_id = i.id and a.status = 'approved'), 0) as net,
    coalesce((select sum(p.amount) from public.payments p
      where p.invoice_id = i.id and p.status = 'recorded'), 0) as paid
  from public.student_invoices i where i.status = 'issued'
), running as (
  select f.*, s.net, s.paid, s.today,
    sum(f.amount) over (partition by f.invoice_id order by f.position) as upto
  from public.fee_installments f join sums s on s.id = f.invoice_id
)
select id as installment_id, institute_id, invoice_id, position, due_on, amount,
  greatest(0, least(upto, net) - paid) - greatest(0, least(upto - amount, net) - paid) as outstanding,
  due_on < today and greatest(0, least(upto, net) - paid) - greatest(0, least(upto - amount, net) - paid) > 0
    as is_overdue
from running;

create view public.invoice_balances with (security_invoker = true) as
select i.id as invoice_id, i.institute_id, i.enrollment_id, i.invoice_no, i.issued_on, i.currency,
  e.student_id, s.full_name as student_name, s.admission_no, e.batch_id,
  i.total_amount, a.adjusted, p.paid,
  case when i.status = 'cancelled' then 0 else i.total_amount - a.adjusted - p.paid end as balance,
  coalesce(d.overdue, 0) as overdue, d.next_due_on,
  case when i.status = 'cancelled' then 'cancelled'
    when i.total_amount - a.adjusted - p.paid = 0 then 'paid'
    when coalesce(d.overdue, 0) > 0 then 'overdue'
    when p.paid > 0 then 'partly_paid' else 'issued' end as state
from public.student_invoices i
join public.enrollments e on e.id = i.enrollment_id
join public.students s on s.id = e.student_id
cross join lateral (select coalesce(sum(amount), 0) as adjusted from public.fee_adjustments
  where invoice_id = i.id and status = 'approved') a
cross join lateral (select coalesce(sum(amount), 0) as paid from public.payments
  where invoice_id = i.id and status = 'recorded') p
left join lateral (select sum(outstanding) filter (where is_overdue) as overdue,
    min(due_on) filter (where outstanding > 0) as next_due_on
  from public.installment_balances where invoice_id = i.id) d on true;

create function app.invoice_balance(p_invoice uuid)
returns numeric language sql stable security definer set search_path = '' as $$
  select i.total_amount
    - coalesce((select sum(amount) from public.fee_adjustments where invoice_id = i.id and status = 'approved'), 0)
    - coalesce((select sum(amount) from public.payments where invoice_id = i.id and status = 'recorded'), 0)
  from public.student_invoices i where i.id = p_invoice
$$;

-- Indian financial year, April to March: 2026-12-28 is in "2026-27".
create function app.financial_year(p_on date) returns text language sql immutable set search_path = '' as $$
  select format('%s-%s', y, right((y + 1)::text, 2))
  from (select extract(year from p_on - interval '3 months')::int as y) x
$$;

-- ---------------------------------------------------------------------------
-- Functions
-- ---------------------------------------------------------------------------

create function app.issue_invoice(p_enrollment uuid, v public.fee_structures)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_today date := app.today(v.institute_id);
  v_year text := app.financial_year(v_today);
begin
  insert into public.student_invoices (institute_id, invoice_no, enrollment_id, fee_structure_id, issued_on,
      total_amount, currency, created_by)
    values (v.institute_id,
      format('INV/%s/%s', v_year, lpad(app.next_number(v.institute_id, 'invoice', v_year)::text, 5, '0')),
      p_enrollment, v.id, v_today,
      (select sum(amount) from public.fee_structure_items where fee_structure_id = v.id),
      (select currency from public.institute_settings where institute_id = v.institute_id), auth.uid())
    returning id into v_id;
  insert into public.invoice_items (institute_id, invoice_id, name, amount)
    select institute_id, v_id, name, amount from public.fee_structure_items where fee_structure_id = v.id;
  insert into public.fee_installments (institute_id, invoice_id, position, due_on, amount)
    select institute_id, v_id, row_number() over (order by due_on), due_on, amount
    from public.fee_structure_terms where fee_structure_id = v.id;
  return v_id;
end $$;

create function app.billable_structure(p_fee_structure_id uuid)
returns public.fee_structures language plpgsql security definer set search_path = '' as $$
declare v public.fee_structures;
begin
  select * into v from public.fee_structures where id = p_fee_structure_id;
  if not found or not app.has(v.institute_id, 'invoices.manage') then
    perform app.fail('not_found');
  end if;
  if v.status <> 'active' then
    perform app.fail('invalid_state', 'Activate the fee structure first');
  end if;
  return v;
end $$;

create function public.issue_invoice(p_enrollment_id uuid, p_fee_structure_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v public.fee_structures := app.billable_structure(p_fee_structure_id);
begin
  if not exists (select 1 from public.enrollments e join public.batches b on b.id = e.batch_id
      where e.id = p_enrollment_id and e.institute_id = v.institute_id and e.status = 'active'
        and b.course_id = v.course_id and b.academic_year_id = v.academic_year_id
        and (v.batch_id is null or v.batch_id = b.id)) then
    perform app.fail('invalid_input', 'This fee structure does not fit the enrollment');
  end if;
  return app.issue_invoice(p_enrollment_id, v);
exception when unique_violation then
  perform app.fail('duplicate', 'This student already has an invoice for this fee structure');
end $$;

-- Issues to every active enrollment that has no invoice for the structure yet.
create function public.issue_batch_invoices(p_fee_structure_id uuid, p_batch_id uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v public.fee_structures := app.billable_structure(p_fee_structure_id);
  v_enrollment uuid;
  v_count int := 0;
begin
  if not exists (select 1 from public.batches b where b.id = p_batch_id and b.institute_id = v.institute_id
      and b.course_id = v.course_id and b.academic_year_id = v.academic_year_id
      and (v.batch_id is null or v.batch_id = b.id)) then
    perform app.fail('invalid_input', 'This fee structure does not fit the batch');
  end if;
  perform 1 from public.fee_structures where id = v.id for update;
  for v_enrollment in
    select e.id from public.enrollments e where e.batch_id = p_batch_id and e.status = 'active'
      and not exists (select 1 from public.student_invoices i
        where i.enrollment_id = e.id and i.fee_structure_id = v.id and i.status = 'issued')
    order by e.enrolled_on, e.id
  loop
    perform app.issue_invoice(v_enrollment, v);
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;

create function public.cancel_invoice(p_invoice_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.student_invoices;
begin
  select * into v from public.student_invoices where id = p_invoice_id for update;
  if not found or not app.has(v.institute_id, 'invoices.manage') then
    perform app.fail('not_found');
  end if;
  if v.status <> 'issued' then
    perform app.fail('invalid_state', 'This invoice is already cancelled');
  end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then
    perform app.fail('invalid_input', 'Give a reason');
  end if;
  if exists (select 1 from public.payments where invoice_id = v.id and status = 'recorded') then
    perform app.fail('invalid_state', 'This invoice has payments. Void them first.');
  end if;
  update public.student_invoices set status = 'cancelled', cancel_reason = trim(p_reason) where id = v.id;
end $$;

create function public.record_payment(p_invoice_id uuid, p_amount numeric, p_method text, p_reference_no text,
  p_paid_on date, p_idempotency_key uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v public.student_invoices;
  v_existing public.payments;
  v_payment uuid;
  v_receipt uuid;
  v_balance numeric;
  v_today date;
  v_year text;
  v_reference text := nullif(trim(coalesce(p_reference_no, '')), '');
begin
  -- The lock makes parallel payments for one invoice wait for each other.
  select * into v from public.student_invoices where id = p_invoice_id for update;
  if not found or not app.has(v.institute_id, 'payments.record') then
    perform app.fail('not_found');
  end if;
  select * into v_existing from public.payments
    where institute_id = v.institute_id and idempotency_key = p_idempotency_key;
  if found then
    if v_existing.invoice_id = v.id and v_existing.amount = p_amount then
      return (select id from public.receipts where payment_id = v_existing.id);
    end if;
    perform app.fail('duplicate', 'This form was already used for another payment. Open it again.');
  end if;
  if v.status <> 'issued' then
    perform app.fail('invalid_state', 'This invoice is cancelled');
  end if;
  v_today := app.today(v.institute_id);
  if p_amount is null or p_amount <= 0 or p_amount <> round(p_amount, 2) then
    perform app.fail('invalid_input', 'Enter an amount above zero');
  end if;
  if p_paid_on is null or p_paid_on > v_today then
    perform app.fail('invalid_input', 'The payment date cannot be in the future');
  end if;
  if p_method <> 'cash' and v_reference is null then
    perform app.fail('invalid_input', 'Enter the reference number of the payment');
  end if;
  v_balance := app.invoice_balance(v.id);
  if p_amount > v_balance then
    perform app.fail('limit_exceeded', format('The amount is more than the balance of %s', v_balance));
  end if;

  insert into public.payments (institute_id, invoice_id, amount, method, reference_no, paid_on, idempotency_key, recorded_by)
    values (v.institute_id, v.id, p_amount, p_method, v_reference, p_paid_on, p_idempotency_key, auth.uid())
    returning id into v_payment;
  v_year := app.financial_year(v_today);
  insert into public.receipts (institute_id, receipt_no, payment_id, snapshot)
    select v.institute_id,
      format('RCP/%s/%s', v_year, lpad(app.next_number(v.institute_id, 'receipt', v_year)::text, 5, '0')),
      v_payment, jsonb_build_object(
        'institute', jsonb_build_object('name', i.name, 'address', st.address, 'phone', st.phone, 'email', st.email),
        'student', jsonb_build_object('name', s.full_name, 'admission_no', s.admission_no),
        'batch', c.name || ' ' || b.name, 'invoice_no', v.invoice_no, 'currency', v.currency,
        'amount', p_amount::text, 'method', p_method, 'reference_no', v_reference, 'paid_on', p_paid_on,
        'balance_after', (v_balance - p_amount)::text,
        'recorded_by', (select full_name from public.profiles where id = auth.uid()))
    from public.institutes i
    join public.institute_settings st on st.institute_id = i.id
    join public.enrollments e on e.id = v.enrollment_id
    join public.students s on s.id = e.student_id
    join public.batches b on b.id = e.batch_id
    join public.courses c on c.id = b.course_id
    where i.id = v.institute_id
    returning id into v_receipt;
  return v_receipt;
exception
  when unique_violation then
    perform app.fail('duplicate', 'A payment with this method and reference number exists already');
  when check_violation then
    perform app.fail('invalid_input');
end $$;

create function public.void_payment(p_payment_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.payments;
begin
  select * into v from public.payments where id = p_payment_id;
  if not found or not app.has(v.institute_id, 'payments.void') then
    perform app.fail('not_found');
  end if;
  -- The same lock order as record_payment.
  perform 1 from public.student_invoices where id = v.invoice_id for update;
  select * into v from public.payments where id = p_payment_id for update;
  if v.status <> 'recorded' then
    perform app.fail('invalid_state', 'This payment is already void');
  end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then
    perform app.fail('invalid_input', 'Give a reason');
  end if;
  update public.payments set status = 'voided', voided_by = auth.uid(), voided_at = now(), void_reason = trim(p_reason)
    where id = v.id;
end $$;

create function public.request_adjustment(p_invoice_id uuid, p_kind text, p_amount numeric, p_reason text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v public.student_invoices;
  v_id uuid;
begin
  select * into v from public.student_invoices where id = p_invoice_id;
  if not found or not app.has(v.institute_id, 'adjustments.request') then
    perform app.fail('not_found');
  end if;
  if v.status <> 'issued' then
    perform app.fail('invalid_state', 'This invoice is cancelled');
  end if;
  if p_amount > app.invoice_balance(v.id) then
    perform app.fail('limit_exceeded', 'The amount is more than the balance');
  end if;
  insert into public.fee_adjustments (institute_id, invoice_id, kind, amount, reason, requested_by)
    values (v.institute_id, v.id, p_kind, p_amount, trim(p_reason), auth.uid()) returning id into v_id;
  return v_id;
exception when check_violation then
  perform app.fail('invalid_input', 'Enter a type, an amount above zero and a reason');
end $$;

create function public.decide_adjustment(p_adjustment_id uuid, p_decision text, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.fee_adjustments;
begin
  select * into v from public.fee_adjustments where id = p_adjustment_id;
  if not found or not app.has(v.institute_id, 'adjustments.approve') then
    perform app.fail('not_found');
  end if;
  if p_decision not in ('approved', 'rejected') then
    perform app.fail('invalid_input');
  end if;
  perform 1 from public.student_invoices where id = v.invoice_id for update;
  select * into v from public.fee_adjustments where id = p_adjustment_id for update;
  if v.status <> 'pending' then
    perform app.fail('invalid_state', 'This request already has a decision');
  end if;
  if v.requested_by = auth.uid() then
    perform app.fail('not_permitted', 'Another person must decide your request');
  end if;
  if p_decision = 'approved' then
    if exists (select 1 from public.student_invoices where id = v.invoice_id and status = 'cancelled') then
      perform app.fail('invalid_state', 'This invoice is cancelled');
    end if;
    if v.amount > app.invoice_balance(v.invoice_id) then
      perform app.fail('limit_exceeded', 'The amount is now more than the balance');
    end if;
  end if;
  update public.fee_adjustments set status = p_decision, decided_by = auth.uid(), decided_at = now(),
    decision_note = nullif(trim(coalesce(p_note, '')), '') where id = v.id;
end $$;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

select app.setup_table('fee_structures', true);
select app.setup_table('fee_structure_items', true);
select app.setup_table('fee_structure_terms', true);
select app.setup_table('student_invoices', true);
select app.setup_table('invoice_items');
select app.setup_table('fee_installments');
select app.setup_table('payments', true);
select app.setup_table('receipts');
select app.setup_table('fee_adjustments', true);

create policy "Read fee structures" on public.fee_structures for select to authenticated
  using (institute_id = any ((select app.granted('fee_structures.read'))::uuid[]));
create policy "Read fee items" on public.fee_structure_items for select to authenticated
  using (institute_id = any ((select app.granted('fee_structures.read'))::uuid[]));
create policy "Read fee terms" on public.fee_structure_terms for select to authenticated
  using (institute_id = any ((select app.granted('fee_structures.read'))::uuid[]));
select app.manage_policy('fee_structures', 'fee_structures.manage', 'name, course_id, batch_id, academic_year_id');
select app.manage_policy('fee_structure_items', 'fee_structures.manage', 'fee_structure_id, name, amount');
select app.manage_policy('fee_structure_terms', 'fee_structures.manage', 'fee_structure_id, due_on, amount');
create policy "Delete fee items" on public.fee_structure_items for delete to authenticated
  using (institute_id = any ((select app.granted('fee_structures.manage'))::uuid[]));
create policy "Delete fee terms" on public.fee_structure_terms for delete to authenticated
  using (institute_id = any ((select app.granted('fee_structures.manage'))::uuid[]));
grant delete on public.fee_structure_items, public.fee_structure_terms to authenticated;

create policy "Read invoices" on public.student_invoices for select to authenticated
  using (institute_id = any ((select app.granted('invoices.read'))::uuid[])
    or enrollment_id = any ((select app.family_enrollments('invoices.read'))::uuid[]));
-- The rows below follow the invoice, whose own policy decides.
create policy "Read invoice items" on public.invoice_items for select to authenticated
  using (invoice_id in (select i.id from public.student_invoices i));
create policy "Read installments" on public.fee_installments for select to authenticated
  using (invoice_id in (select i.id from public.student_invoices i));
create policy "Read payments" on public.payments for select to authenticated
  using (institute_id = any ((select app.granted('payments.read'))::uuid[])
    or invoice_id in (select i.id from public.student_invoices i
      where i.enrollment_id = any ((select app.family_enrollments('payments.read'))::uuid[])));
create policy "Read receipts" on public.receipts for select to authenticated
  using (payment_id in (select p.id from public.payments p));
create policy "Read adjustments" on public.fee_adjustments for select to authenticated
  using (institute_id = any ((select app.granted('invoices.read'))::uuid[])
    or (status = 'approved' and invoice_id in (select i.id from public.student_invoices i
      where i.enrollment_id = any ((select app.family_enrollments('invoices.read'))::uuid[]))));

grant select on public.student_invoices, public.invoice_items, public.fee_installments, public.payments,
  public.receipts, public.fee_adjustments, public.installment_balances, public.invoice_balances to authenticated;
grant execute on function public.set_fee_structure_status(uuid, text), public.issue_invoice(uuid, uuid),
  public.issue_batch_invoices(uuid, uuid), public.cancel_invoice(uuid, text),
  public.record_payment(uuid, numeric, text, text, date, uuid), public.void_payment(uuid, text),
  public.request_adjustment(uuid, text, numeric, text), public.decide_adjustment(uuid, text, text) to authenticated;
