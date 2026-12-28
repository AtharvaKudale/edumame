-- Parents already get notices about assignments and exams. This lets them open what the notice is about.
-- Questions, answers, attempts, submitted work, marks and feedback stay hidden from them.
insert into public.role_permissions (role_key, permission_key, scope) values
  ('parent', 'assignments.read', 'linked'),
  ('parent', 'exams.read', 'linked');

-- Tells a family only whether work was handed in. The work itself needs submissions.read.
create function public.list_handed_in(p_assignment_ids uuid[])
returns table (assignment_id uuid, enrollment_id uuid)
language sql stable security definer set search_path = '' as $$
  select distinct s.assignment_id, s.enrollment_id from public.assignment_submissions s
  where s.assignment_id = any (p_assignment_ids)
    and s.enrollment_id = any ((select app.family_enrollments('assignments.read'))::uuid[])
$$;
revoke execute on function public.list_handed_in(uuid[]) from public, anon;
grant execute on function public.list_handed_in(uuid[]) to authenticated;
