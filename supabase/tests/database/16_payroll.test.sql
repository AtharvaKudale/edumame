begin;
\ir helpers.psql
select no_plan();
-- Last month, so that no test depends on the day it runs.
create table pg_temp.m as select (date_trunc('month', current_date) - interval '1 month')::date as d;
create function pg_temp.month() returns date language sql stable security definer as $$ select d from pg_temp.m $$;
create function pg_temp.days() returns numeric language sql stable security definer as
  $$ select extract(day from d + interval '1 month - 1 day') from pg_temp.m $$;
grant execute on function pg_temp.month(), pg_temp.days() to authenticated;
select tests.keep('st', (select id from staff_profiles where user_id = tests.id('teacher')));
select tests.keep('st2', (select id from staff_profiles where user_id = tests.id('teacher2')));

select tests.login('teacher');
select throws_ok($$ select save_pay_terms(tests.id('st'), pg_temp.month(), 90000, 0) $$, 'P0001', 'not_found', 'nobody sets the own pay');
select throws_ok($$ select prepare_payroll(tests.id('alpha'), pg_temp.month()) $$, 'P0001', 'not_permitted', 'or prepares payroll');
select is_empty($$ select 1 from list_payroll_staff(tests.id('alpha')) $$, 'or lists the staff');
select tests.login('accountant');
select throws_ok($$ select save_pay_terms(tests.id('st'), pg_temp.month() + 4, 30000, 0) $$, 'P0001', 'invalid_input', 'terms start on the first');
select throws_ok($$ select save_pay_terms(tests.id('st'), pg_temp.month(), 0, 0) $$, 'P0001', 'invalid_input', 'terms need an amount');
select throws_ok($$ select save_pay_terms(tests.id('st'), pg_temp.month(), 500, -5) $$, 'P0001', 'invalid_input', 'no negative rate');
select lives_ok($$ select save_pay_terms(tests.id('st'), pg_temp.month(), 30000, 250) $$, 'salary and lectures');
select lives_ok($$ select save_pay_terms(tests.id('st2'), pg_temp.month(), 0, 400) $$, 'lectures only');
select isnt_empty($$ select 1 from list_payroll_staff(tests.id('alpha')) $$, 'the accountant lists the staff');

-- Facts of the month: 1 absent, 1 half day, 2 days unpaid leave of which 1 was worked, 1 casual leave day, 2 lectures
select tests.logout();
insert into staff_attendance (institute_id, staff_id, held_on, status) select tests.id('alpha'), tests.id('st'), pg_temp.month() + n, s
  from (values (1, 'absent'), (2, 'half_day'), (3, 'present'), (6, 'leave')) x(n, s);
insert into staff_leave_requests (institute_id, staff_id, kind, starts_on, ends_on, reason, status) values
  (tests.id('alpha'), tests.id('st'), 'unpaid', pg_temp.month() + 3, pg_temp.month() + 4, 'Trip', 'approved'),
  (tests.id('alpha'), tests.id('st'), 'casual', pg_temp.month() + 6, pg_temp.month() + 6, 'Casual', 'approved'),
  (tests.id('alpha'), tests.id('st'), 'unpaid', pg_temp.month() + 9, pg_temp.month() + 9, 'Pending', 'pending');
update teacher_assignments set starts_on = pg_temp.month() - 30 where staff_id = tests.id('st');
insert into attendance_sessions (institute_id, batch_id, subject_id, held_on, status, submitted_at, taken_by) values
  (tests.id('alpha'), tests.id('batchA'), tests.id('maths'), pg_temp.month() + 7, 'submitted', now(), tests.id('teacher')),
  (tests.id('alpha'), tests.id('batchA'), tests.id('maths'), pg_temp.month() + 8, 'submitted', now(), tests.id('admin')),
  (tests.id('alpha'), tests.id('batchA'), tests.id('maths'), pg_temp.month() + 9, 'draft', null, tests.id('teacher')),
  (tests.id('alpha'), tests.id('batchA'), tests.id('physics'), pg_temp.month() + 9, 'submitted', now(), tests.id('teacher'));

select tests.login('accountant');
select throws_ok($$ select prepare_payroll(tests.id('alpha'), (pg_temp.month() + interval '3 months')::date) $$, 'P0001', 'invalid_input', 'no future month');
select is(prepare_payroll(tests.id('alpha'), pg_temp.month()), 2, 'two drafts, only for people with pay terms');
select tests.keep('slip', (select id from payslips where staff_id = tests.id('st')));
select is((select unpaid_days from payslips where id = tests.id('slip')), 2.5, 'absent, half day and the unpaid leave day not worked');
select is((select lecture_count from payslips where id = tests.id('slip')), 2, 'submitted classes of the own allocation');
select is((select salary_pay from payslips where id = tests.id('slip')), round(30000 * (pg_temp.days() - 2.5) / pg_temp.days(), 2), 'salary for the paid days');
select is((select net_pay from payslips where id = tests.id('slip')), (select salary_pay + 500 from payslips where id = tests.id('slip')), 'plus the lectures');
select throws_ok($$ select save_payslip(tests.id('slip'), 2, 0, 9999999, 0, 0) $$, 'P0001', 'invalid_input', 'the net pay is never negative');
select throws_ok($$ select save_payslip(tests.id('slip'), 2, 100, 0, 0, 0) $$, 'P0001', 'invalid_input', 'an addition needs a note');
select throws_ok($$ select save_payslip(tests.id('slip'), 2, 0, -1, 0, 0) $$, 'P0001', 'invalid_input', 'no negative deduction');
select lives_ok($$ select save_payslip(tests.id('slip'), 3, 1000, 1800, 200, 0, 'Festival bonus') $$, 'typed amounts');
select is(prepare_payroll(tests.id('alpha'), pg_temp.month()), 2, 'preparing again');
select results_eq($$ select lecture_count, allowance, provident_fund, tax, net_pay - salary_pay from payslips where id = tests.id('slip') $$,
  $$ values (3, 1000.00, 1800.00, 200.00, -250.00) $$, 'keeps the typed amounts');
select throws_ok($$ select approve_payslip(tests.id('slip')) $$, 'P0001', 'not_found', 'an accountant does not approve');
select throws_ok($$ select record_payslip_payment(tests.id('slip'), current_date, 'cash') $$, 'P0001', 'invalid_state', 'or pay a draft');
select throws_ok($$ update payslips set tax = 0 $$, '42501', null, 'or edit directly');

select tests.login('teacher');
select is_empty($$ select 1 from payslips $$, 'a teacher does not see a draft');
select is_empty($$ select 1 from pay_terms $$, 'or any pay terms');
select tests.login('admin');
select lives_ok($$ select approve_payslip(tests.id('slip')) $$, 'an administrator approves');
select matches((select payslip_no from payslips where id = tests.id('slip')), '^PAY/\d{4}-\d{2}/00001$', 'with a number');
select throws_ok($$ select approve_payslip(tests.id('slip')) $$, 'P0001', 'invalid_state', 'once');
select throws_ok($$ select save_payslip(tests.id('slip'), 9, 0, 0, 0, 0) $$, 'P0001', 'invalid_state', 'an approved payslip does not change');
select is(prepare_payroll(tests.id('alpha'), pg_temp.month()), 1, 'nor when preparing again');
select throws_ok($$ select save_pay_terms(tests.id('st'), pg_temp.month(), 1, 0) $$, 'P0001', 'invalid_state', 'and its terms are fixed');
select lives_ok($$ select reopen_payslip(tests.id('slip')) $$, 'it can be reopened');
select lives_ok($$ select approve_payslip(tests.id('slip')) $$, 'and approved again');
select matches((select payslip_no from payslips where id = tests.id('slip')), '00001$', 'with the same number');

select tests.login('teacher');
select is((select count(*)::int from payslips), 1, 'the teacher sees the own payslip');
select is((select count(*)::int from notifications where link = '/payslips'), 2, 'and was told');
select throws_ok($$ select reopen_payslip(tests.id('slip')) $$, 'P0001', 'not_found', 'and cannot reopen it');
select tests.login('teacher2');
select is_empty($$ select 1 from payslips $$, 'a colleague sees nothing');
select tests.login('student');
select is_empty($$ select 1 from payslips union all select 1 from pay_terms $$, 'nor does a student');
select tests.login('outsider');
select is_empty($$ select 1 from payslips union all select 1 from pay_terms $$, 'nor another institute');
select throws_ok($$ select record_payslip_payment(tests.id('slip'), current_date, 'cash') $$, 'P0001', 'not_found', 'which cannot pay it');

select tests.login('accountant');
select throws_ok($$ select record_payslip_payment(tests.id('slip'), current_date + 2, 'cash') $$, 'P0001', 'invalid_input', 'no payment in the future');
select throws_ok($$ select record_payslip_payment(tests.id('slip'), current_date, 'gold') $$, 'P0001', 'invalid_input', 'or by an unknown method');
select lives_ok($$ select record_payslip_payment(tests.id('slip'), current_date, 'bank_transfer', 'UTR1') $$, 'the payment is recorded');
select throws_ok($$ select record_payslip_payment(tests.id('slip'), current_date, 'cash') $$, 'P0001', 'invalid_state', 'once');
select tests.login('admin');
select throws_ok($$ select reopen_payslip(tests.id('slip')) $$, 'P0001', 'invalid_state', 'a paid payslip is final');

-- A person who joined during the month
select tests.logout();
update staff_profiles set joined_on = pg_temp.month() + 10 where id = tests.id('st2');
select tests.login('accountant');
select save_pay_terms(tests.id('st2'), pg_temp.month(), 31000, 0);
select prepare_payroll(tests.id('alpha'), pg_temp.month());
select is((select salary_pay from payslips where staff_id = tests.id('st2')), round(31000 * (pg_temp.days() - 10) / pg_temp.days(), 2), 'is paid from the first day of work');

select tests.logout();
set local role anon;
select throws_ok($$ select 1 from payslips $$, '42501', null, 'a visitor reads nothing');
select throws_ok($$ select approve_payslip(gen_random_uuid()) $$, '42501', null, 'and calls nothing');
reset role;
select * from finish();
rollback;
