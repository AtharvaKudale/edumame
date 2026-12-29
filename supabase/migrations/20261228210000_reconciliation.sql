-- Payment reconciliation: deposits from a bank statement against recorded payments, and a daily cash count.
insert into public.permissions (key, description)
  values ('payments.reconcile', 'Compare payments with bank statements and count cash');
insert into public.role_permissions (role_key, permission_key, scope) values
  ('administrator', 'payments.reconcile', 'institute'), ('accountant', 'payments.reconcile', 'institute');

create table public.bank_statements (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null references public.institutes (id) on delete restrict,
  account_name text not null check (length(trim(account_name)) between 1 and 80),
  file_name text not null check (length(file_name) <= 200),
  imported_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (institute_id, id)
);

create table public.bank_statement_lines (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  statement_id uuid not null,
  account_name text not null,
  transacted_on date not null,
  description text not null default '' check (length(description) <= 500),
  reference_no text not null default '' check (length(reference_no) <= 80),
  amount numeric(12, 2) not null check (amount > 0),
  -- Tells equal lines of one day apart.
  occurrence smallint not null,
  status text not null default 'open' check (status in ('open', 'matched', 'ignored')),
  note text check (length(note) <= 500),
  decided_by uuid references public.profiles (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (institute_id, id),
  foreign key (institute_id, statement_id) references public.bank_statements (institute_id, id),
  check ((status = 'open') = (decided_at is null)),
  check (status <> 'ignored' or length(trim(note)) >= 3)
);
-- A line that is in two statement files is stored once.
create unique index bank_statement_lines_once on public.bank_statement_lines
  (institute_id, lower(account_name), transacted_on, amount, md5(description), reference_no, occurrence);
create index on public.bank_statement_lines (institute_id, status, transacted_on);

create table public.payment_matches (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  payment_id uuid not null unique,
  line_id uuid not null,
  matched_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (institute_id, payment_id) references public.payments (institute_id, id),
  foreign key (institute_id, line_id) references public.bank_statement_lines (institute_id, id)
);
create index on public.payment_matches (line_id);

create table public.cash_counts (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null references public.institutes (id) on delete restrict,
  counted_on date not null,
  expected numeric(12, 2) not null,
  counted numeric(12, 2) not null check (counted >= 0),
  note text check (length(note) <= 500),
  counted_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (institute_id, counted_on),
  check (counted = expected or length(trim(note)) >= 3)
);

select app.setup_table('bank_statements', true);
select app.setup_table('bank_statement_lines');
select app.setup_table('payment_matches', true);
select app.setup_table('cash_counts', true);
create policy "Read statements" on public.bank_statements for select to authenticated
  using (institute_id = any ((select app.granted('payments.reconcile'))::uuid[]));
create policy "Read statement lines" on public.bank_statement_lines for select to authenticated
  using (institute_id = any ((select app.granted('payments.reconcile'))::uuid[]));
create policy "Read matches" on public.payment_matches for select to authenticated
  using (institute_id = any ((select app.granted('payments.reconcile'))::uuid[]));
create policy "Read cash counts" on public.cash_counts for select to authenticated
  using (institute_id = any ((select app.granted('payments.reconcile'))::uuid[]));
grant select on public.bank_statements, public.bank_statement_lines, public.payment_matches, public.cash_counts
  to authenticated;

create function app.reference_key(p_text text) returns text language sql immutable set search_path = '' as $$
  select upper(regexp_replace(coalesce(p_text, ''), '[^A-Za-z0-9]', '', 'g'))
$$;

-- Pairs a line with a payment only when amount, date and reference agree and no other pair is possible.
create function app.match_open_lines(p_institute uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_count int;
begin
  with pairs as (
    select l.id as line_id, p.id as payment_id,
      count(*) over (partition by l.id) as per_line, count(*) over (partition by p.id) as per_payment
    from public.bank_statement_lines l
    join public.payments p on p.institute_id = l.institute_id and p.amount = l.amount
      and p.status = 'recorded' and p.method <> 'cash'
      and l.transacted_on between p.paid_on - 7 and p.paid_on + 10
      and length(app.reference_key(p.reference_no)) >= 6
      and position(app.reference_key(p.reference_no)
        in app.reference_key(l.reference_no) || '|' || app.reference_key(l.description)) > 0
    where l.institute_id = p_institute and l.status = 'open'
      and not exists (select 1 from public.payment_matches m where m.payment_id = p.id)
  ), added as (
    insert into public.payment_matches (institute_id, payment_id, line_id, matched_by)
      select p_institute, payment_id, line_id, auth.uid() from pairs where per_line = 1 and per_payment = 1
      returning line_id
  )
  update public.bank_statement_lines l set status = 'matched', note = null, decided_by = auth.uid(), decided_at = now()
    from added where l.id = added.line_id;
  get diagnostics v_count = row_count;
  return v_count;
end $$;

-- One import or match at a time in an institute.
create function app.lock_reconciliation(p_institute uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform app.require(p_institute, 'payments.reconcile');
  perform pg_advisory_xact_lock(hashtextextended('reconcile:' || p_institute, 0));
end $$;

-- p_lines: [{"date": "2026-12-28", "description": "...", "reference": "...", "amount": "1500.00"}], deposits only.
create function public.import_bank_statement(p_institute_id uuid, p_account_name text, p_file_name text, p_lines jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_total int;
  v_added int;
begin
  perform app.lock_reconciliation(p_institute_id);
  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) not between 1 and 5000 then
    perform app.fail('invalid_input', 'The file needs between 1 and 5000 deposits');
  end if;
  v_total := jsonb_array_length(p_lines);
  insert into public.bank_statements (institute_id, account_name, file_name, imported_by)
    values (p_institute_id, trim(p_account_name), left(p_file_name, 200), auth.uid()) returning id into v_id;
  insert into public.bank_statement_lines
      (institute_id, statement_id, account_name, transacted_on, description, reference_no, amount, occurrence)
    select p_institute_id, v_id, trim(p_account_name), x.on_date, x.description, x.reference, x.amount,
      row_number() over (partition by x.on_date, x.amount, x.description, x.reference order by x.position)
    from (select (e ->> 'date')::date as on_date, left(trim(coalesce(e ->> 'description', '')), 500) as description,
        left(trim(coalesce(e ->> 'reference', '')), 80) as reference, (e ->> 'amount')::numeric as amount, position
      from jsonb_array_elements(p_lines) with ordinality as t (e, position)) x
    on conflict do nothing;
  get diagnostics v_added = row_count;
  if v_added = 0 then
    perform app.fail('duplicate', 'Every deposit in this file was imported before');
  end if;
  return jsonb_build_object('added', v_added, 'known', v_total - v_added,
    'matched', app.match_open_lines(p_institute_id));
exception
  when check_violation or not_null_violation or invalid_text_representation or datetime_field_overflow
    or invalid_datetime_format or numeric_value_out_of_range then
    perform app.fail('invalid_input', 'The file has a line with a wrong date or amount');
end $$;

create function public.match_bank_lines(p_institute_id uuid)
returns integer language plpgsql security definer set search_path = '' as $$
begin
  perform app.lock_reconciliation(p_institute_id);
  return app.match_open_lines(p_institute_id);
end $$;

create function app.open_line(p_line uuid)
returns public.bank_statement_lines language plpgsql security definer set search_path = '' as $$
declare v public.bank_statement_lines;
begin
  select * into v from public.bank_statement_lines where id = p_line;
  if not found or not app.has(v.institute_id, 'payments.reconcile') then
    perform app.fail('not_found');
  end if;
  perform app.lock_reconciliation(v.institute_id);
  select * into v from public.bank_statement_lines where id = p_line for update;
  return v;
end $$;

-- One deposit can hold several payments, such as a day of card payments less the bank's charge.
create function public.match_bank_line(p_line_id uuid, p_payment_ids uuid[], p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v public.bank_statement_lines := app.open_line(p_line_id);
  v_ids uuid[] := array(select distinct unnest(p_payment_ids));
  v_sum numeric;
  v_count int;
begin
  if v.status <> 'open' then
    perform app.fail('invalid_state', 'This deposit is already settled');
  end if;
  if cardinality(v_ids) not between 1 and 200 then
    perform app.fail('invalid_input', 'Choose at least one payment');
  end if;
  perform 1 from public.payments where id = any (v_ids) order by id for update;
  select count(*), sum(amount) into v_count, v_sum from public.payments p
    where p.id = any (v_ids) and p.institute_id = v.institute_id and p.status = 'recorded' and p.method <> 'cash'
      and not exists (select 1 from public.payment_matches m where m.payment_id = p.id);
  if v_count <> cardinality(v_ids) then
    perform app.fail('invalid_state', 'A chosen payment is void or already matched');
  end if;
  if v_sum <> v.amount and length(trim(coalesce(p_note, ''))) < 3 then
    perform app.fail('invalid_input', format('The payments add up to %s, but the deposit is %s. Explain the difference in the note.', v_sum, v.amount));
  end if;
  insert into public.payment_matches (institute_id, payment_id, line_id, matched_by)
    select v.institute_id, unnest(v_ids), v.id, auth.uid();
  update public.bank_statement_lines set status = 'matched', note = nullif(trim(coalesce(p_note, '')), ''),
    decided_by = auth.uid(), decided_at = now() where id = v.id;
end $$;

create function public.ignore_bank_line(p_line_id uuid, p_note text)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.bank_statement_lines := app.open_line(p_line_id);
begin
  if v.status <> 'open' then
    perform app.fail('invalid_state', 'This deposit is already settled');
  end if;
  if length(trim(coalesce(p_note, ''))) < 3 then
    perform app.fail('invalid_input', 'Say what this deposit is');
  end if;
  update public.bank_statement_lines set status = 'ignored', note = trim(p_note), decided_by = auth.uid(),
    decided_at = now() where id = v.id;
  perform app.log(v.institute_id, 'ignore', 'bank_statement_lines', v.id::text, null, jsonb_build_object('note', trim(p_note)));
end $$;

create function app.reopen_line(p_line uuid)
returns void language sql security definer set search_path = '' as $$
  delete from public.payment_matches where line_id = p_line;
  update public.bank_statement_lines set status = 'open', note = null, decided_by = null, decided_at = null
    where id = p_line;
$$;

create function public.reopen_bank_line(p_line_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.bank_statement_lines := app.open_line(p_line_id);
begin
  if v.status = 'open' then
    perform app.fail('invalid_state', 'This deposit is already open');
  end if;
  perform app.reopen_line(v.id);
  perform app.log(v.institute_id, 'reopen', 'bank_statement_lines', v.id::text,
    jsonb_build_object('status', v.status, 'note', v.note));
end $$;

-- A voided payment no longer explains the deposit, so the deposit needs attention again.
create function app.release_voided_payment() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform app.reopen_line(line_id) from public.payment_matches where payment_id = new.id;
  return null;
end $$;
create trigger release_match after update of status on public.payments
  for each row when (new.status = 'voided' and old.status <> 'voided') execute function app.release_voided_payment();

create function public.save_cash_count(p_institute_id uuid, p_counted_on date, p_counted numeric, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_expected numeric;
begin
  perform app.require(p_institute_id, 'payments.reconcile');
  if p_counted_on is null or p_counted_on > app.today(p_institute_id) then
    perform app.fail('invalid_input', 'The date cannot be in the future');
  end if;
  select coalesce(sum(amount), 0) into v_expected from public.payments
    where institute_id = p_institute_id and status = 'recorded' and method = 'cash' and paid_on = p_counted_on;
  if p_counted is distinct from v_expected and length(trim(coalesce(p_note, ''))) < 3 then
    perform app.fail('invalid_input', format('The recorded cash is %s. Explain the difference in the note.', v_expected));
  end if;
  insert into public.cash_counts as c (institute_id, counted_on, expected, counted, note, counted_by)
    values (p_institute_id, p_counted_on, v_expected, p_counted, nullif(trim(coalesce(p_note, '')), ''), auth.uid())
    on conflict (institute_id, counted_on) do update set expected = excluded.expected, counted = excluded.counted,
      note = excluded.note, counted_by = excluded.counted_by;
exception when check_violation or not_null_violation then
  perform app.fail('invalid_input', 'Enter the counted cash');
end $$;

-- Days with cash. "recorded" is today's value, so a payment voided after the count shows as a difference.
create function public.list_cash_days(p_institute_id uuid)
returns table (day date, payments bigint, recorded numeric, counted numeric, note text)
language sql stable set search_path = '' as $$
  select coalesce(p.paid_on, c.counted_on), coalesce(p.payments, 0), coalesce(p.amount, 0), c.counted, c.note
  from (select paid_on, count(*) as payments, sum(amount) as amount from public.payments
    where institute_id = p_institute_id and method = 'cash' and status = 'recorded' group by paid_on) p
  full join (select * from public.cash_counts where institute_id = p_institute_id) c on c.counted_on = p.paid_on
  where (select app.has(p_institute_id, 'payments.reconcile'))
  order by 1 desc
$$;

-- Payments that could explain a deposit: the same amount first, then the nearest date.
create function public.suggest_bank_payments(p_line_id uuid, p_search text default null)
returns table (payment_id uuid, paid_on date, method text, reference_no text, amount numeric, student_name text,
  invoice_no text)
language sql stable set search_path = '' as $$
  select p.id, p.paid_on, p.method, p.reference_no, p.amount, s.full_name, i.invoice_no
  from public.bank_statement_lines l
  join public.payments p on p.institute_id = l.institute_id and p.status = 'recorded' and p.method <> 'cash'
  join public.student_invoices i on i.id = p.invoice_id
  join public.enrollments e on e.id = i.enrollment_id
  join public.students s on s.id = e.student_id
  where l.id = p_line_id and not exists (select 1 from public.payment_matches m where m.payment_id = p.id)
    and (coalesce(p_search, '') = ''
      or position(lower(p_search) in lower(concat_ws(' ', s.full_name, i.invoice_no, p.reference_no))) > 0)
  order by p.amount = l.amount desc, abs(p.paid_on - l.transacted_on), p.id
  limit 50
$$;

create function public.reconciliation_summary(p_institute_id uuid)
returns table (open_lines bigint, open_amount numeric, unmatched_payments bigint, unmatched_amount numeric,
  cash_days bigint)
language sql stable set search_path = '' as $$
  select l.n, l.amount, p.n, p.amount, (select count(*) from public.list_cash_days(p_institute_id) d
    where d.counted is distinct from d.recorded)
  from (select count(*) as n, coalesce(sum(amount), 0) as amount from public.bank_statement_lines
    where institute_id = p_institute_id and status = 'open') l
  cross join (select count(*) as n, coalesce(sum(y.amount), 0) as amount from public.payments y
    where y.institute_id = p_institute_id and y.status = 'recorded' and y.method <> 'cash'
      and not exists (select 1 from public.payment_matches m where m.payment_id = y.id)) p
  where (select app.has(p_institute_id, 'payments.reconcile'))
$$;

grant execute on function public.import_bank_statement(uuid, text, text, jsonb), public.match_bank_lines(uuid),
  public.match_bank_line(uuid, uuid[], text), public.ignore_bank_line(uuid, text), public.reopen_bank_line(uuid),
  public.save_cash_count(uuid, date, numeric, text), public.list_cash_days(uuid),
  public.suggest_bank_payments(uuid, text), public.reconciliation_summary(uuid) to authenticated;
