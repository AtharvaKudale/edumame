-- Students can check in with the location of their phone. A location can be faked, so a check-in is a hint for the
-- teacher and never an attendance record. Only the distance is stored, not where the student was.
insert into public.permissions (key, description) values
  ('check_in.manage', 'Set the places where students can check in'),
  ('check_in.create', 'Check in at the institute with the phone');
insert into public.role_permissions (role_key, permission_key, scope) values
  ('administrator', 'check_in.manage', 'institute'),
  ('student', 'check_in.create', 'own');

create table public.check_in_places (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null references public.institutes (id),
  name text not null check (length(trim(name)) between 1 and 150),
  latitude numeric(9, 6) not null check (latitude between -90 and 90),
  longitude numeric(9, 6) not null check (longitude between -180 and 180),
  radius_m int not null default 150 check (radius_m between 50 and 2000),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (institute_id, id)
);

create table public.student_check_ins (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  student_id uuid not null,
  place_id uuid not null,
  held_on date not null,
  distance_m int not null,
  created_at timestamptz not null default now(),
  unique (student_id, held_on),
  foreign key (institute_id, student_id) references public.students (institute_id, id),
  foreign key (institute_id, place_id) references public.check_in_places (institute_id, id)
);
create index on public.student_check_ins (institute_id, held_on);

create function app.distance_m(lat1 float8, lon1 float8, lat2 float8, lon2 float8)
returns float8 language sql immutable set search_path = '' as $$
  select 12742000 * asin(least(1, sqrt(sin(radians(lat2 - lat1) / 2) ^ 2
    + cos(radians(lat1)) * cos(radians(lat2)) * sin(radians(lon2 - lon1) / 2) ^ 2)))
$$;

create function public.check_in(p_latitude float8, p_longitude float8, p_accuracy_m float8)
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare
  s public.students;
  v_place public.check_in_places;
  v_distance float8;
  v_time timestamptz;
begin
  select * into s from public.students where user_id = auth.uid() and status = 'active'
    and id = any (app.family_students('check_in.create')) limit 1;
  if not found then perform app.fail('not_permitted'); end if;
  if p_latitude is null or p_longitude is null or p_accuracy_m is null or p_accuracy_m < 0
      or not (p_latitude between -90 and 90 and p_longitude between -180 and 180) then
    perform app.fail('invalid_input', 'The location could not be read');
  end if;
  if p_accuracy_m > 200 then
    perform app.fail('invalid_state', 'The location is not exact enough. Turn on GPS and try again near a window.');
  end if;
  if app.is_holiday(s.institute_id, app.today(s.institute_id)) then
    perform app.fail('invalid_state', 'Today is a holiday');
  end if;
  select * into v_place from public.check_in_places p
    where p.institute_id = s.institute_id and p.archived_at is null
    order by app.distance_m(p_latitude, p_longitude, p.latitude, p.longitude) - p.radius_m limit 1;
  if not found then perform app.fail('invalid_state', 'Check-in is not in use'); end if;
  v_distance := app.distance_m(p_latitude, p_longitude, v_place.latitude, v_place.longitude);
  if v_distance > v_place.radius_m then
    perform app.fail('invalid_state', 'You are too far from ' || v_place.name || ' to check in');
  end if;
  insert into public.student_check_ins (institute_id, student_id, place_id, held_on, distance_m)
    values (s.institute_id, s.id, v_place.id, app.today(s.institute_id), round(v_distance))
    on conflict (student_id, held_on) do nothing;
  select created_at into v_time from public.student_check_ins
    where student_id = s.id and held_on = app.today(s.institute_id);
  return v_time;
end $$;

select app.setup_table('check_in_places', true);
select app.setup_table('student_check_ins');
create policy "Members read places" on public.check_in_places for select to authenticated
  using (institute_id = any ((select app.member_institutes())::uuid[]));
select app.manage_policy('check_in_places', 'check_in.manage', 'name, latitude, longitude, radius_m, archived_at');
create policy "Read check-ins" on public.student_check_ins for select to authenticated
  using (institute_id = any ((select app.granted('attendance.read'))::uuid[])
    or student_id = any ((select app.scope_students('attendance.read'))::uuid[]));
grant select on public.student_check_ins to authenticated;
revoke execute on function public.check_in(float8, float8, float8) from public, anon;
grant execute on function public.check_in(float8, float8, float8) to authenticated;
