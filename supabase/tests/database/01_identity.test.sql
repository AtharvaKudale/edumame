begin;
\ir helpers.psql
select no_plan();

-- Every public table has RLS, and nobody signed out has any access.
select is((select count(*)::int from pg_tables where schemaname = 'public' and not rowsecurity), 0,
  'every public table has RLS enabled');
select is((select count(*)::int from information_schema.role_table_grants
  where table_schema = 'public' and grantee = 'anon'), 0, 'anon has no table grants');
select results_eq($$ select p.proname::text collate "default" from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname in ('public', 'app') and has_function_privilege('anon', p.oid, 'execute') order by 1 $$,
  array['get_join_page', 'get_join_request', 'list_join_institutes', 'submit_join_request'],
  'anon can only ask to join, and follow the request');
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname in ('public', 'app') and p.prosecdef
    and not coalesce(array_to_string(p.proconfig, ',') like '%search_path=%', false)), 0,
  'every security definer function pins its search_path');
select is((select count(*)::int from information_schema.tables t
  where table_schema = 'public' and table_type = 'BASE TABLE'
    and table_name not in ('institutes', 'profiles', 'notification_preferences', 'roles', 'permissions', 'role_permissions')
    and not exists (select 1 from information_schema.columns c where c.table_schema = 'public'
      and c.table_name = t.table_name and c.column_name = 'institute_id')), 0,
  'every tenant table carries institute_id');

-- Institutes
select tests.login('admin');
select is((select count(*)::int from institutes), 1, 'an administrator sees one institute');
select lives_ok($$ update institutes set name = 'Renamed' $$, 'an administrator renames the institute');
select is((select count(*)::int from audit_logs where action = 'update' and entity_type = 'institutes'), 1,
  'the rename is audited');
select throws_ok($$ insert into audit_logs (action, entity_type) values ('x', 'x') $$, '42501', null,
  'nobody writes the audit log directly');
select throws_ok($$ insert into membership_roles (institute_id, membership_id, role_key)
  values (tests.id('alpha'), tests.id('admin@alpha'), 'teacher') $$, '42501', null, 'roles have no direct write');
select throws_ok($$ update institute_settings set time_zone = 'Mars/Base' $$, 'P0001', 'invalid_input',
  'an unknown time zone is refused');

select tests.login('teacher');
update institutes set name = 'Hacked';
select is((select name from institutes), 'Renamed', 'a teacher cannot rename the institute');
select is((select count(*)::int from profiles), 1, 'a teacher sees only their own profile');
select is((select count(*)::int from institute_memberships), 1, 'a teacher sees only their own membership');
select is((select count(*)::int from audit_logs), 0, 'a teacher sees no audit entries');
select throws_ok($$ select set_member_roles(tests.id('teacher@alpha'), array['administrator']) $$, 'P0001',
  'not_found', 'a teacher cannot make themselves administrator');

-- Another institute
select tests.login('outsider');
select is((select count(*)::int from institute_memberships where institute_id = tests.id('alpha')), 0,
  'an outsider sees no members of alpha');
select throws_ok($$ select set_member_status(tests.id('teacher@alpha'), 'disabled') $$, 'P0001', 'not_found',
  'an outsider cannot disable a member of alpha');

-- Administrators
select tests.login('admin');
select throws_ok($$ select set_member_status(tests.id('admin@alpha'), 'disabled') $$, 'P0001', 'invalid_state',
  'the last administrator cannot be disabled');
select throws_ok($$ select set_member_roles(tests.id('admin@alpha'), array['teacher']) $$, 'P0001',
  'invalid_state', 'the last administrator cannot be demoted');
select throws_ok($$ select set_member_roles(tests.id('teacher@alpha'), array['king']) $$, 'P0001',
  'invalid_input', 'an unknown role is refused');
select lives_ok($$ select set_member_roles(tests.id('teacher@alpha'), array['teacher', 'accountant']) $$,
  'an administrator gives several roles');
select is((select count(*)::int from membership_roles where membership_id = tests.id('teacher@alpha')), 2,
  'both roles are stored');

-- Leaving ends access at once
select is((select count(*)::int from batches), 2, 'administrators see all batches');
select tests.login('teacher2');
select is((select count(*)::int from students), 1, 'teacher2 sees the students of batch B');
select tests.login('admin');
select lives_ok($$ select save_staff(tests.id('teacher2@alpha'), 'teacher2', 'Tutor', null, current_date, 'left') $$,
  'staff can be marked as left');
select tests.login('teacher2');
select is((select count(*)::int from students), 0, 'someone who left sees nothing');
select is(jsonb_array_length(get_my_context() -> 'memberships'), 0, 'someone who left has no membership context');
select tests.logout();

select throws_ok($$ delete from audit_logs $$, 'P0001', 'invalid_state', 'even the owner cannot delete audit entries');
select * from finish();
rollback;
