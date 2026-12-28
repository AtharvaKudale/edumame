begin;
\ir helpers.psql
select no_plan();

select tests.login('accountant');
insert into fee_structures (institute_id, name, course_id, academic_year_id)
  values (tests.id('alpha'), 'Annual', tests.id('course'), tests.id('year'));
select tests.keep('fs', (select id from fee_structures));
insert into fee_structure_items (institute_id, fee_structure_id, name, amount)
  values (tests.id('alpha'), tests.id('fs'), 'Tuition', 900.50), (tests.id('alpha'), tests.id('fs'), 'Lab', 99.50);
insert into fee_structure_terms (institute_id, fee_structure_id, due_on, amount)
  values (tests.id('alpha'), tests.id('fs'), current_date - 10, 400);
select throws_ok($$ select set_fee_structure_status(tests.id('fs'), 'active') $$, 'P0001', 'invalid_state', 'installments must add up');
insert into fee_structure_terms (institute_id, fee_structure_id, due_on, amount)
  values (tests.id('alpha'), tests.id('fs'), current_date + 20, 600);
select throws_ok($$ select issue_invoice(tests.id('e1'), tests.id('fs')) $$, 'P0001', 'invalid_state', 'a draft cannot be billed');
select lives_ok($$ select set_fee_structure_status(tests.id('fs'), 'active') $$, 'a balanced structure is activated');
select throws_ok($$ update fee_structure_items set amount = 1 $$, 'P0001', 'invalid_state', 'an active structure is locked');
select throws_ok($$ update fee_structures set status = 'draft' $$, '42501', null, 'the status changes only through the function');

select is(issue_batch_invoices(tests.id('fs'), tests.id('batchA')), 1, 'a batch is billed');
select is(issue_batch_invoices(tests.id('fs'), tests.id('batchA')), 0, 'billing twice adds nothing');
select throws_ok($$ select issue_invoice(tests.id('e1'), tests.id('fs')) $$, 'P0001', 'duplicate', 'one invoice per structure');
select tests.keep('inv', (select id from student_invoices));
select matches((select invoice_no from student_invoices), '^INV/\d{4}-\d{2}/00001$', 'invoice number');
select results_eq($$ select balance, overdue, state from invoice_balances $$, $$ values (1000.00, 400.00, 'overdue') $$, 'the first installment is overdue');

-- Payments
select throws_ok($$ select record_payment(tests.id('inv'), 1000.01, 'cash', null, current_date - 1, gen_random_uuid()) $$, 'P0001', 'limit_exceeded', 'no overpayment');
select throws_ok($$ select record_payment(tests.id('inv'), 0, 'cash', null, current_date - 1, gen_random_uuid()) $$, 'P0001', 'invalid_input', 'no zero payment');
select throws_ok($$ select record_payment(tests.id('inv'), 10, 'upi', ' ', current_date - 1, gen_random_uuid()) $$, 'P0001', 'invalid_input', 'a non-cash payment needs a reference');
select throws_ok($$ select record_payment(tests.id('inv'), 10, 'cash', null, current_date + 2, gen_random_uuid()) $$, 'P0001', 'invalid_input', 'no future payment');
select throws_ok($$ select record_payment(tests.id('inv'), 10, 'barter', 'x', current_date - 1, gen_random_uuid()) $$, 'P0001', 'invalid_input', 'unknown method');
select tests.keep('r1', record_payment(tests.id('inv'), 450.25, 'upi', 'UTR1', current_date - 1, '00000000-0000-4000-8000-000000000001'));
select is(record_payment(tests.id('inv'), 450.25, 'upi', 'UTR1', current_date - 1, '00000000-0000-4000-8000-000000000001'),
  tests.id('r1'), 'the same form returns the same receipt');
select is((select count(*)::int from payments), 1, 'and records one payment');
select throws_ok($$ select record_payment(tests.id('inv'), 5, 'cash', null, current_date - 1, '00000000-0000-4000-8000-000000000001') $$, 'P0001', 'duplicate', 'a key cannot serve two payments');
select throws_ok($$ select record_payment(tests.id('inv'), 5, 'upi', 'utr1', current_date - 1, gen_random_uuid()) $$, 'P0001', 'duplicate', 'a reference is used once');
select results_eq($$ select outstanding, is_overdue from installment_balances order by position $$,
  $$ values (0.00, false), (549.75, false) $$, 'the oldest installment is settled first');
select results_eq($$ select paid, balance, state from invoice_balances $$, $$ values (450.25, 549.75, 'partly_paid') $$, 'partly paid');
select is((select snapshot ->> 'balance_after' from receipts), '549.75', 'the receipt keeps the balance');
select throws_ok($$ update receipts set receipt_no = 'X' $$, '42501', null, 'a receipt cannot be edited');
select throws_ok($$ insert into payments (institute_id, invoice_id, amount, method, paid_on, idempotency_key)
  values (tests.id('alpha'), tests.id('inv'), 1, 'cash', current_date, gen_random_uuid()) $$, '42501', null, 'payments only through the function');
select throws_ok($$ select void_payment((select id from payments), 'Mistake') $$, 'P0001', 'not_found', 'an accountant cannot void');
select throws_ok($$ select cancel_invoice(tests.id('inv'), 'Mistake') $$, 'P0001', 'invalid_state', 'an invoice with payments stays');

-- Adjustments need two people.
select tests.keep('adj', request_adjustment(tests.id('inv'), 'discount', 100, 'Sibling discount'));
select is((select balance from invoice_balances), 549.75, 'a request changes nothing');
select throws_ok($$ select decide_adjustment(tests.id('adj'), 'approved') $$, 'P0001', 'not_found', 'an accountant cannot approve');
select tests.logout();
insert into membership_roles (institute_id, membership_id, role_key)
  values (tests.id('alpha'), tests.id('accountant@alpha'), 'administrator');
select tests.login('accountant');
select throws_ok($$ select decide_adjustment(tests.id('adj'), 'approved') $$, 'P0001', 'not_permitted', 'nobody approves the own request');
select tests.logout();
delete from membership_roles where membership_id = tests.id('accountant@alpha') and role_key = 'administrator';
select tests.login('admin');
select lives_ok($$ select decide_adjustment(tests.id('adj'), 'approved') $$, 'an administrator approves');
select results_eq($$ select adjusted, balance from invoice_balances $$, $$ values (100.00, 449.75) $$, 'the balance falls');
select throws_ok($$ select decide_adjustment(tests.id('adj'), 'rejected') $$, 'P0001', 'invalid_state', 'a decision is final');

-- Families
select tests.login('parent');
select is((select balance from invoice_balances), 449.75, 'a parent sees the balance of the child');
select is((select count(*)::int from receipts), 1, 'and the receipt');
select tests.login('student2');
select is((select count(*)::int from invoice_balances), 0, 'another student sees no invoice');
select is((select count(*)::int from payments), 0, 'and no payment');
select is((select count(*)::int from fee_installments), 0, 'and no installment');
select tests.login('teacher');
select is((select count(*)::int from student_invoices), 0, 'a teacher sees no invoice');
select tests.login('admissions');
select is((select count(*)::int from payments), 0, 'admission staff see no payment');
select is((select count(*)::int from fee_structures), 1, 'but can quote fees');
select tests.login('outsider');
select is((select count(*)::int from student_invoices), 0, 'another institute sees nothing');
select throws_ok($$ select void_payment((select id from payments), 'x y z') $$, 'P0001', 'not_found', 'another institute cannot void');

-- Void
select tests.login('admin');
select throws_ok($$ select void_payment((select id from payments), ' ') $$, 'P0001', 'invalid_input', 'a void needs a reason');
select lives_ok($$ select void_payment((select id from payments), 'Cheque bounced') $$, 'an administrator voids');
select is((select balance from invoice_balances), 900.00, 'the balance returns');
select throws_ok($$ select void_payment((select id from payments), 'Again') $$, 'P0001', 'invalid_state', 'only once');
select ok((select count(*) > 0 from audit_logs where entity_type = 'payments' and action = 'update'), 'the void is audited');
select tests.login('accountant');
select lives_ok($$ select record_payment(tests.id('inv'), 900, 'upi', 'UTR1', current_date - 1, gen_random_uuid()) $$, 'the reference is free again');
select is((select state from invoice_balances), 'paid', 'paid in full');
select matches((select receipt_no from receipts r join payments p on p.id = r.payment_id where p.status = 'recorded'), '00002$', 'receipt numbers continue');
select tests.logout();
select is(app.financial_year('2027-03-31'), '2026-27', 'March belongs to the earlier financial year');
select is(app.financial_year('2027-04-01'), '2027-28', 'April starts a new one');
select * from finish();
rollback;
