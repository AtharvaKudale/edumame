begin;
\ir helpers.psql
select no_plan();

select tests.login('parent');
select tests.keep('ticket', open_ticket(tests.id('alpha'), 'fees', 'Receipt', 'I need the receipt of June.'));
select matches((select ticket_no from help_tickets), '^HD/\d{4}-\d{2}/00001$', 'a ticket gets a number');
select throws_ok($$ select open_ticket(tests.id('alpha'), 'pizza', 'x', 'y') $$, 'P0001', 'invalid_input', 'the category must be known');
select throws_ok($$ select open_ticket(tests.id('beta'), 'fees', 'x', 'y') $$, 'P0001', 'not_permitted', 'not in another institute');
select throws_ok($$ insert into help_tickets (institute_id, ticket_no, category, title, body, author_name) values (tests.id('alpha'), 'x', 'fees', 'x', 'y', 'z') $$, '42501', null, 'no direct writes');
select throws_ok($$ select update_ticket(tests.id('ticket'), 'solved', 'high', null) $$, 'P0001', 'not_found', 'the author does not manage it');
select throws_ok($$ select reply_to_ticket(tests.id('ticket'), 'secret', true) $$, 'P0001', 'not_permitted', 'or write office notes');
select tests.login('student');
select is_empty($$ select 1 from help_tickets $$, 'the child does not read the ticket of the parent');
select throws_ok($$ select reply_to_ticket(tests.id('ticket'), 'hi') $$, 'P0001', 'not_found', 'or answer it');
select tests.login('teacher');
select is_empty($$ select 1 from help_tickets $$, 'nor a teacher');
select throws_ok($$ select * from list_helpdesk_staff(tests.id('alpha')) $$, 'P0001', 'not_permitted', 'who does not see the list of helpers');

select tests.login('admin');
select is((select count(*)::int from notifications where kind = 'helpdesk'), 1, 'the office gets a notice');
select lives_ok($$ select reply_to_ticket(tests.id('ticket'), 'Ask accounts first', true) $$, 'the office writes a note');
select is((select status from help_tickets), 'open', 'which changes nothing');
select reply_to_ticket(tests.id('ticket'), 'Here it is.');
select is((select status from help_tickets), 'in_progress', 'an answer starts the work');
select lives_ok($$ select update_ticket(tests.id('ticket'), 'solved', 'low', tests.id('admin')) $$, 'and the office solves it');
select throws_ok($$ select update_ticket(tests.id('ticket'), 'open', 'low', tests.id('teacher')) $$, 'P0001', 'invalid_input', 'a teacher cannot be the helper');
select isnt_empty($$ select 1 from list_helpdesk_staff(tests.id('alpha')) $$, 'the office sees the helpers');

select tests.login('parent');
select is((select count(*)::int from help_replies), 1, 'the author does not read the office note');
select is((select count(*)::int from notifications where kind = 'helpdesk'), 2, 'but heard about the answer and the end');
select reply_to_ticket(tests.id('ticket'), 'It is the wrong month.');
select is((select status from help_tickets), 'open', 'a new question opens it again');
select lives_ok($$ select solve_own_ticket(tests.id('ticket')) $$, 'the author can close it');
select throws_ok($$ delete from help_replies $$, '42501', null, 'replies stay');
select tests.login('outsider');
select is_empty($$ select 1 from help_tickets $$, 'another institute reads nothing');
select throws_ok($$ select update_ticket(tests.id('ticket'), 'open', 'low', null) $$, 'P0001', 'not_found', 'and changes nothing');
select tests.logout();
set local role anon;
select throws_ok($$ select open_ticket(gen_random_uuid(), 'fees', 'x', 'y') $$, '42501', null, 'a visitor opens no ticket');
reset role;
select * from finish();
rollback;
