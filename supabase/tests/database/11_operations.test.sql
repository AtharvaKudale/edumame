begin;
\ir helpers.psql
select no_plan();

-- Branches and departments
select tests.login('admin');
insert into branches (institute_id, code, name) values (tests.id('alpha'), 'EAST', 'East branch');
insert into departments (institute_id, code, name, head_staff_id)
  values (tests.id('alpha'), 'SCI', 'Science', tests.id('staff:teacher'));
select tests.keep('east', (select id from branches)), tests.keep('sci', (select id from departments));
select lives_ok($$ update batches set branch_id = tests.id('east') where id = tests.id('batchA') $$, 'a batch joins a branch');
select lives_ok($$ update courses set department_id = tests.id('sci') where id = tests.id('course') $$, 'a course joins a department');
select lives_ok($$ select save_staff(tests.id('teacher@alpha'), 'teacher', 'Tutor', null, null, 'active', tests.id('east'), tests.id('sci')) $$,
  'staff get a branch and department');
select results_eq($$ select branch_id, department_id from staff_profiles where id = tests.id('staff:teacher') $$,
  $$ values (tests.id('east'), tests.id('sci')) $$, 'both are stored');
select lives_ok($$ select save_staff(tests.id('teacher2@alpha'), 'teacher2', 'Tutor', null, null, 'active') $$, 'the shorter call still works');
select throws_ok($$ insert into branches (institute_id, code, name) values (tests.id('alpha'), 'EAST', 'Again') $$, '23505', null, 'a code is used once');
select tests.login('outsider');
select is_empty($$ select 1 from branches union all select 1 from departments $$, 'another institute sees neither');
insert into branches (institute_id, code, name) values (tests.id('beta'), 'B', 'Beta branch');
select tests.keep('beta branch', (select id from branches));
select throws_ok($$ insert into departments (institute_id, code, name) values (tests.id('alpha'), 'X', 'X') $$, '42501', null, 'nor adds one');
select tests.login('admin');
select throws_ok($$ update batches set branch_id = tests.id('beta branch') where id = tests.id('batchA') $$, '23503', null, 'a branch of another institute is refused');
select throws_ok($$ select save_staff(tests.id('teacher@alpha'), 'teacher', 'Tutor', null, null, 'active', tests.id('beta branch')) $$, 'P0001', 'invalid_input', 'for staff too');
select tests.login('student');
select is((select count(*)::int from branches), 1, 'members read branches');
select throws_ok($$ insert into branches (institute_id, code, name) values (tests.id('alpha'), 'Z', 'Z') $$, '42501', null, 'a student cannot add one');
select is_empty($$ update branches set name = 'x' returning 1 $$, 'nor rename one');
select tests.login('accountant');
select throws_ok($$ insert into branches (institute_id, code, name) values (tests.id('alpha'), 'Z', 'Z') $$, '42501', null, 'nor can the accountant');

-- Bills and payments
insert into fee_structures (institute_id, name, course_id, academic_year_id)
  values (tests.id('alpha'), 'Annual', tests.id('course'), tests.id('year'));
select tests.keep('fs', (select id from fee_structures));
insert into fee_structure_items (institute_id, fee_structure_id, name, amount) values (tests.id('alpha'), tests.id('fs'), 'Tuition', 10000);
insert into fee_structure_terms (institute_id, fee_structure_id, due_on, amount) values (tests.id('alpha'), tests.id('fs'), current_date + 5, 10000);
select set_fee_structure_status(tests.id('fs'), 'active');
select tests.keep('i1', issue_invoice(tests.id('e1'), tests.id('fs'))), tests.keep('i2', issue_invoice(tests.id('e2'), tests.id('fs')));
create function pg_temp.pay(p_key text, p_invoice text, p_amount numeric, p_method text, p_ref text) returns uuid language plpgsql as $$
declare v uuid := record_payment(tests.id(p_invoice), p_amount, p_method, p_ref, current_date - 2, gen_random_uuid());
begin
  return tests.keep(p_key, (select payment_id from receipts where id = v));
end $$;
select pg_temp.pay('upi', 'i1', 1000, 'upi', 'UTR-123456789'), pg_temp.pay('card1', 'i1', 600, 'card', 'CARD0001'),
  pg_temp.pay('card2', 'i2', 400, 'card', 'CARD0002'), pg_temp.pay('short', 'i2', 50, 'cheque', '77'),
  pg_temp.pay('cash', 'i1', 300, 'cash', null), pg_temp.pay('cash2', 'i2', 200.50, 'cash', null);

create function pg_temp.lines(variadic p text[]) returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object('date', split_part(x, '|', 1), 'description', split_part(x, '|', 2),
    'reference', split_part(x, '|', 3), 'amount', split_part(x, '|', 4))) from unnest(p) x $$;
select tests.keep('none', gen_random_uuid());
select is(import_bank_statement(tests.id('alpha'), 'Main', 'dec.csv', pg_temp.lines(
    (current_date - 1) || '|UPI/utr123456789/STUDENT||1000', (current_date - 1) || '|Card settlement||980',
    (current_date - 1) || '|CHQ 77||50', (current_date - 1) || '|Interest||12.40', (current_date - 1) || '|Interest||12.40')),
  '{"added": 5, "known": 0, "matched": 1}'::jsonb, 'a statement is stored and the clear pair matched');
select is((select payment_id from payment_matches), tests.id('upi'), 'the reference inside the text finds the payment');
select is((select status from bank_statement_lines where amount = 50), 'open', 'a short reference is left to a person');
select throws_ok($$ select import_bank_statement(tests.id('alpha'), 'main', 'again.csv', pg_temp.lines((current_date - 1) || '|Interest||12.40')) $$,
  'P0001', 'duplicate', 'the same file adds nothing');
select is(import_bank_statement(tests.id('alpha'), 'Main', 'next.csv', pg_temp.lines(
    (current_date - 1) || '|Interest||12.40', current_date || '|New||5')) ->> 'known', '1', 'an overlapping file skips known lines');
select is((select count(*)::int from bank_statement_lines where description = 'Interest'), 2, 'two equal lines of one file both count');
select throws_ok($$ select import_bank_statement(tests.id('alpha'), 'Main', 'x.csv', pg_temp.lines('2026-02-31|x||5')) $$, 'P0001', 'invalid_input', 'an impossible date');
select throws_ok($$ select import_bank_statement(tests.id('alpha'), 'Main', 'x.csv', pg_temp.lines(current_date || '|x||-5')) $$, 'P0001', 'invalid_input', 'a negative amount');
select throws_ok($$ select import_bank_statement(tests.id('alpha'), 'Main', 'x.csv', '[]') $$, 'P0001', 'invalid_input', 'an empty file');
select throws_ok($$ select import_bank_statement(tests.id('beta'), 'Main', 'x.csv', pg_temp.lines(current_date || '|x||5')) $$, 'P0001', 'not_permitted', 'another institute');

select tests.keep('card line', (select id from bank_statement_lines where amount = 980)),
  tests.keep('interest', (select id from bank_statement_lines where description = 'Interest' order by occurrence limit 1)),
  tests.keep('upi line', (select id from bank_statement_lines where amount = 1000));
select throws_ok($$ select match_bank_line(tests.id('card line'), array[tests.id('card1'), tests.id('card2')]) $$, 'P0001', 'invalid_input', 'a difference needs a note');
select throws_ok($$ select match_bank_line(tests.id('card line'), array[tests.id('cash')], 'cash') $$, 'P0001', 'invalid_state', 'cash is not in the bank');
select throws_ok($$ select match_bank_line(tests.id('card line'), array[tests.id('upi')], 'again') $$, 'P0001', 'invalid_state', 'a payment is matched once');
select throws_ok($$ select match_bank_line(tests.id('card line'), '{}', 'none') $$, 'P0001', 'invalid_input', 'nothing chosen');
select lives_ok($$ select match_bank_line(tests.id('card line'), array[tests.id('card1'), tests.id('card2')], 'Card charge 20') $$, 'several payments in one deposit');
select throws_ok($$ select match_bank_line(tests.id('card line'), array[tests.id('short')], 'more') $$, 'P0001', 'invalid_state', 'a settled deposit is closed');
select throws_ok($$ select ignore_bank_line(tests.id('interest'), ' ') $$, 'P0001', 'invalid_input', 'ignoring needs a reason');
select lives_ok($$ select ignore_bank_line(tests.id('interest'), 'Bank interest') $$, 'a deposit that is no fee');
select results_eq($$ select open_lines, unmatched_payments, unmatched_amount, cash_days from reconciliation_summary(tests.id('alpha')) $$,
  $$ values (3::bigint, 1::bigint, 50.00, 1::bigint) $$, 'what is left');
select is((select payment_id from suggest_bank_payments((select id from bank_statement_lines where amount = 50))), tests.id('short'), 'open payments are suggested');
select is_empty($$ select 1 from suggest_bank_payments(tests.id('interest'), 'nobody') $$, 'the search narrows them');
select lives_ok($$ select reopen_bank_line(tests.id('interest')) $$, 'a decision can be undone');
select throws_ok($$ select reopen_bank_line(tests.id('interest')) $$, 'P0001', 'invalid_state', 'only once');
select throws_ok($$ update bank_statement_lines set status = 'ignored' $$, '42501', null, 'no direct edits');
select throws_ok($$ delete from payment_matches $$, '42501', null, 'nor direct deletes');

-- Cash
select results_eq($$ select payments, recorded, counted from list_cash_days(tests.id('alpha')) $$, $$ values (2::bigint, 500.50, null::numeric) $$, 'cash of the day');
select throws_ok($$ select save_cash_count(tests.id('alpha'), current_date - 2, 500) $$, 'P0001', 'invalid_input', 'a difference needs a note');
select throws_ok($$ select save_cash_count(tests.id('alpha'), current_date + 2, 0) $$, 'P0001', 'invalid_input', 'not in the future');
select throws_ok($$ select save_cash_count(tests.id('alpha'), current_date - 2, null, 'none') $$, 'P0001', 'invalid_input', 'a count is needed');
select lives_ok($$ select save_cash_count(tests.id('alpha'), current_date - 2, 500, 'Coin missing') $$, 'a count with a difference');
select lives_ok($$ select save_cash_count(tests.id('alpha'), current_date - 2, 500.50) $$, 'a corrected count');
select results_eq($$ select expected, counted, note from cash_counts $$, $$ values (500.50, 500.50, null::text) $$, 'the last count stands');

-- Voiding a payment opens its deposit again, with every payment in it.
select tests.login('admin');
select lives_ok($$ select void_payment(tests.id('card1'), 'Charged back') $$, 'a matched payment can be voided');
select is((select status from bank_statement_lines where id = tests.id('card line')), 'open', 'its deposit needs attention');
select is((select count(*)::int from payment_matches where line_id = tests.id('card line')), 0, 'and holds no payment');
select void_payment(tests.id('cash'), 'Wrong invoice');
select is((select recorded from list_cash_days(tests.id('alpha'))), 200.50, 'the counted day shows the change');
select is(match_bank_lines(tests.id('alpha')), 0, 'nothing more matches by itself');
select results_eq($$ select branch_name, batches, students, collected, outstanding from report_branches(tests.id('alpha'), current_date - 30, current_date) $$,
  $$ values ('East branch', 1::bigint, 1::bigint, 1000.00, 9000.00), ('No branch', 1::bigint, 1::bigint, 650.50, 9349.50) $$, 'the branch report');
select isnt_empty($$ select 1 from audit_logs where action = 'ignore' and entity_type = 'bank_statement_lines' $$, 'decisions are logged');

-- Everyone else
create function pg_temp.denied(p_name text) returns setof text language plpgsql as $$
begin
  perform tests.login(p_name);
  return next is_empty($q$ select 1 from bank_statements union all select 1 from bank_statement_lines union all
    select 1 from payment_matches union all select 1 from cash_counts $q$, p_name || ' reads nothing');
  return next is_empty($q$ select 1 from list_cash_days(tests.id('alpha')) $q$, p_name || ' reads no cash days');
  return next is_empty($q$ select 1 from reconciliation_summary(tests.id('alpha')) $q$, p_name || ' reads no summary');
  return next is_empty($q$ select 1 from suggest_bank_payments(tests.id('interest')) $q$, p_name || ' gets no suggestions');
  return next is_empty($q$ select 1 from report_branches(tests.id('alpha'), current_date - 30, current_date) $q$, p_name || ' reads no branch report');
  return next throws_ok($q$ select match_bank_lines(tests.id('alpha')) $q$, 'P0001', 'not_permitted', p_name || ' cannot match');
  return next throws_ok($q$ select ignore_bank_line(tests.id('interest'), 'mine') $q$, 'P0001', 'not_found', p_name || ' cannot ignore');
  return next throws_ok($q$ select reopen_bank_line(tests.id('upi line')) $q$, 'P0001', 'not_found', p_name || ' cannot reopen');
  return next throws_ok($q$ select save_cash_count(tests.id('alpha'), current_date, 0) $q$, 'P0001', 'not_permitted', p_name || ' cannot count cash');
end $$;
select pg_temp.denied(p) from unnest(array['admissions', 'teacher', 'student', 'parent', 'outsider']) p;
select tests.logout();
set local role anon;
select throws_ok($$ select match_bank_lines(tests.id('alpha')) $$, '42501', null, 'a visitor cannot match');
select throws_ok($$ select 1 from branches $$, '42501', null, 'or read branches');
reset role;
select * from finish();
rollback;
