-- Where a person stopped in a video, and their private notes and bookmarks. Nobody else can read them.
create table public.video_positions (
  institute_id uuid not null,
  resource_id uuid not null,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  position_seconds int not null check (position_seconds between 0 and 86400),
  duration_seconds int check (duration_seconds between 1 and 86400),
  is_finished boolean generated always as (coalesce(position_seconds >= duration_seconds * 0.95, false)) stored,
  updated_at timestamptz not null default now(),
  primary key (user_id, resource_id),
  foreign key (institute_id, resource_id) references public.learning_resources (institute_id, id) on delete cascade
);
create index on public.video_positions (resource_id);

create table public.video_notes (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  resource_id uuid not null,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  at_seconds int not null check (at_seconds between 0 and 86400),
  -- A bookmark is a note without text.
  body text check (length(trim(body)) between 1 and 2000),
  created_at timestamptz not null default now(),
  foreign key (institute_id, resource_id) references public.learning_resources (institute_id, id) on delete cascade
);
create index on public.video_notes (user_id, resource_id);
create index on public.video_notes (resource_id);

select app.setup_table('video_positions');
select app.setup_table('video_notes');

-- The subquery on learning_resources runs with the policies of the reader, so access to the lesson decides.
create policy "Read own positions" on public.video_positions for select to authenticated
  using (user_id = (select auth.uid()) and resource_id in (select r.id from public.learning_resources r));
create policy "Save own positions" on public.video_positions for insert to authenticated
  with check (user_id = (select auth.uid()) and resource_id in (select r.id from public.learning_resources r));
create policy "Move own positions" on public.video_positions for update to authenticated
  using (user_id = (select auth.uid()) and resource_id in (select r.id from public.learning_resources r))
  with check (user_id = (select auth.uid()));
grant select, insert (institute_id, resource_id, position_seconds, duration_seconds),
  update (position_seconds, duration_seconds) on public.video_positions to authenticated;

create policy "Read own notes" on public.video_notes for select to authenticated
  using (user_id = (select auth.uid()) and resource_id in (select r.id from public.learning_resources r));
create policy "Write own notes" on public.video_notes for insert to authenticated
  with check (user_id = (select auth.uid()) and resource_id in (select r.id from public.learning_resources r));
create policy "Remove own notes" on public.video_notes for delete to authenticated
  using (user_id = (select auth.uid()));
grant select, delete, insert (institute_id, resource_id, at_seconds, body) on public.video_notes to authenticated;

create function public.save_video_position(p_resource_id uuid, p_position int, p_duration int default null)
returns void language plpgsql security invoker set search_path = '' as $$
declare v_institute uuid;
begin
  select institute_id into v_institute from public.learning_resources where id = p_resource_id;
  if v_institute is null then
    perform app.fail('not_found');
  end if;
  insert into public.video_positions (institute_id, resource_id, position_seconds, duration_seconds)
    values (v_institute, p_resource_id, p_position, p_duration)
    on conflict (user_id, resource_id) do update
      set position_seconds = excluded.position_seconds, duration_seconds = excluded.duration_seconds;
exception when check_violation or not_null_violation then
  perform app.fail('invalid_input');
end $$;
revoke execute on function public.save_video_position(uuid, int, int) from public, anon;
grant execute on function public.save_video_position(uuid, int, int) to authenticated;
