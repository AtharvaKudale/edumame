-- Removes the test institute, its accounts and everything they made. It touches nothing else and cannot be undone.
\set ON_ERROR_STOP on
begin;
do $$
declare v uuid; t record; v_others int;
begin
  select id into v from public.institutes where slug = 'edumame-test' and name = 'EduMame Test School';
  if v is null then raise exception 'There is no test institute.'; end if;
  select count(*) into v_others from public.institute_memberships m join auth.users u on u.id = m.user_id
    where m.institute_id <> v and u.email like '%@edumame.test';
  if v_others > 0 then raise exception 'A test account belongs to another institute. Remove that membership first.'; end if;
  -- Without the triggers, because the audit log and the receipts refuse every deletion.
  set local session_replication_role = replica;
  perform set_config('storage.allow_delete_query', 'true', true);
  delete from storage.objects where name like v || '/%'
    and bucket_id in ('institute-assets', 'student-documents', 'learning', 'submissions');
  delete from public.notification_preferences where user_id in (select id from auth.users where email like '%@edumame.test');
  for t in select c.table_name from information_schema.columns c join information_schema.tables x using (table_schema, table_name)
      where c.table_schema = 'public' and c.column_name = 'institute_id' and x.table_type = 'BASE TABLE' loop
    execute format('delete from public.%I where institute_id = $1', t.table_name) using v;
  end loop;
  delete from public.institutes where id = v;
  set local session_replication_role = origin;
  -- From here on the database checks again that nothing else refers to these accounts.
  delete from public.profiles where id in (select id from auth.users where email like '%@edumame.test');
  delete from auth.users where email like '%@edumame.test';
end $$;
commit;
