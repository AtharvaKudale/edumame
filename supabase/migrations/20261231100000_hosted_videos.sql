-- Videos on a video host, which keeps them in several sizes: recordings of live classes, and videos that a teacher uploads
-- into a lesson. The database knows who may watch. The web server signs links that expire.

create table public.hosted_videos (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  -- The id at the video host. It opens nothing without a signature.
  host_id uuid not null unique,
  title text not null check (length(trim(title)) between 1 and 150),
  -- What it was made for. A recording can also be in a lesson.
  lesson_id uuid,
  live_class_id uuid,
  duration_seconds integer check (duration_seconds between 1 and 86400),
  -- The player leaves out what is before and after. The file itself stays complete.
  trim_start integer not null default 0 check (trim_start >= 0),
  trim_end integer,
  -- The moment of the first picture, which places the chat beside the video.
  recorded_at timestamptz,
  uploaded_at timestamptz,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (institute_id, id),
  foreign key (institute_id, lesson_id) references public.lessons (institute_id, id),
  foreign key (institute_id, live_class_id) references public.live_classes (institute_id, id),
  check (num_nonnulls(lesson_id, live_class_id) = 1),
  check (trim_start < coalesce(trim_end, duration_seconds, 86400)),
  check (trim_end <= duration_seconds),
  check (uploaded_at is null or duration_seconds is not null)
);
create index on public.hosted_videos (live_class_id);
create index on public.hosted_videos (lesson_id);

alter table public.learning_resources add column hosted_video_id uuid;
alter table public.learning_resources add foreign key (institute_id, hosted_video_id) references public.hosted_videos (institute_id, id);
create index on public.learning_resources (hosted_video_id);
alter table public.learning_resources drop constraint learning_resources_check;
alter table public.learning_resources add constraint learning_resources_source check (
  num_nonnulls(storage_path, url, hosted_video_id) = 1 and (kind = 'file') = (storage_path is not null)
  and (hosted_video_id is null or kind = 'video'));

-- The module that gets the recording as a new lesson.
alter table public.live_classes add column module_id uuid;
alter table public.live_classes add foreign key (institute_id, module_id) references public.learning_modules (institute_id, id);
create index on public.live_classes (module_id);

select app.setup_table('hosted_videos', true);
-- Whoever may open the lesson or the live class may watch. The subqueries run with the policies of the reader.
create policy "Read hosted videos" on public.hosted_videos for select to authenticated
  using (live_class_id = any ((select app.run_live_classes())::uuid[])
    or lesson_id = any ((select app.staff_lessons('content.manage'))::uuid[])
    or (uploaded_at is not null and (live_class_id in (select c.id from public.live_classes c where c.status = 'scheduled')
      or id in (select r.hosted_video_id from public.learning_resources r where r.hosted_video_id is not null))));
grant select on public.hosted_videos to authenticated;

-- The chat plays beside the recording, for those who may see the class.
create policy "Read messages of a recording" on public.live_class_messages for select to authenticated
  using (live_class_id in (select v.live_class_id from public.hosted_videos v where v.uploaded_at is not null)
    and live_class_id in (select c.id from public.live_classes c));

create function app.managed_video(p_id uuid)
returns public.hosted_videos language plpgsql security definer set search_path = '' as $$
declare v public.hosted_videos;
begin
  select * into v from public.hosted_videos where id = p_id for update;
  if not found or not (v.live_class_id = any (app.run_live_classes()) or v.lesson_id = any (app.staff_lessons('content.manage'))) is true then
    perform app.fail('not_found');
  end if;
  return v;
end $$;

-- True when the user may add a video to this lesson or live class. The web server asks before it opens a place at the host.
create function public.can_host_video(p_lesson_id uuid, p_live_class_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select num_nonnulls(p_lesson_id, p_live_class_id) = 1 and coalesce(p_lesson_id = any (app.staff_lessons('content.manage')), false)
    or num_nonnulls(p_lesson_id, p_live_class_id) = 1 and coalesce(p_live_class_id = any (app.run_live_classes()), false)
$$;

create function public.start_hosted_video(p_host_id uuid, p_title text, p_lesson_id uuid, p_live_class_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not public.can_host_video(p_lesson_id, p_live_class_id) then
    perform app.fail('not_found');
  end if;
  insert into public.hosted_videos (institute_id, host_id, title, lesson_id, live_class_id)
    select x.institute_id, p_host_id, left(trim(p_title), 150), p_lesson_id, p_live_class_id
    from (select institute_id from public.lessons where id = p_lesson_id
      union all select institute_id from public.live_classes where id = p_live_class_id) x returning id into v_id;
  return v_id;
exception when check_violation or not_null_violation then
  perform app.fail('invalid_input');
  when unique_violation then perform app.fail('duplicate');
end $$;

-- Puts the recording of a class into the module that the teacher chose, once.
create function app.publish_recording(p_video public.hosted_videos)
returns void language plpgsql security definer set search_path = '' as $$
declare
  c public.live_classes;
  v_lesson uuid;
begin
  select * into c from public.live_classes where id = p_video.live_class_id;
  if c.module_id is null or p_video.uploaded_at is null
    or exists (select 1 from public.learning_resources where hosted_video_id = p_video.id) then
    return;
  end if;
  insert into public.lessons (institute_id, module_id, title, position, status)
    select c.institute_id, c.module_id, p_video.title, least(1000, coalesce(max(l.position), 0) + 1), 'published'
    from public.lessons l where l.module_id = c.module_id returning id into v_lesson;
  insert into public.learning_resources (institute_id, lesson_id, kind, title, hosted_video_id)
    values (c.institute_id, v_lesson, 'video', p_video.title, p_video.id);
end $$;

-- The upload is complete. Students can open the video from now on.
create function public.finish_hosted_video(p_id uuid, p_duration int, p_trim_start int, p_trim_end int, p_recorded_at timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.hosted_videos := app.managed_video(p_id);
begin
  if v.uploaded_at is not null then
    perform app.fail('invalid_state');
  end if;
  update public.hosted_videos set uploaded_at = now(), duration_seconds = p_duration, trim_start = coalesce(p_trim_start, 0),
    trim_end = p_trim_end, recorded_at = p_recorded_at where id = v.id returning * into v;
  if v.lesson_id is not null then
    insert into public.learning_resources (institute_id, lesson_id, kind, title, hosted_video_id)
      values (v.institute_id, v.lesson_id, 'video', v.title, v.id);
  else
    perform app.publish_recording(v);
  end if;
exception when check_violation then
  perform app.fail('invalid_input', 'The end must be after the start, and inside the video');
end $$;

create function public.trim_hosted_video(p_id uuid, p_trim_start int, p_trim_end int)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.hosted_videos := app.managed_video(p_id);
begin
  if p_trim_start is null or p_trim_end > v.duration_seconds then
    perform app.fail('invalid_input', 'The end must be after the start, and inside the video');
  end if;
  update public.hosted_videos set trim_start = p_trim_start, trim_end = p_trim_end where id = v.id;
exception when check_violation then
  perform app.fail('invalid_input', 'The end must be after the start, and inside the video');
end $$;

-- Takes the video out of EduMame and returns its id at the host, where the web server deletes the file.
create function public.remove_hosted_video(p_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v public.hosted_videos := app.managed_video(p_id);
begin
  delete from public.learning_resources where hosted_video_id = v.id;
  delete from public.hosted_videos where id = v.id;
  return v.host_id;
end $$;

-- Chooses the module for the recording, or none. A recording that is already there goes in at once.
create function public.set_recording_module(p_id uuid, p_module_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  c public.live_classes := app.managed_live_class(p_id);
  v public.hosted_videos;
begin
  if p_module_id is not null and not exists (select 1 from public.learning_modules m join public.module_batches mb on mb.module_id = m.id
      where m.id = p_module_id and m.subject_id = c.subject_id and m.archived_at is null and mb.batch_id = c.batch_id) then
    perform app.fail('invalid_input', 'Choose a module of this subject that is published to this batch');
  end if;
  update public.live_classes set module_id = p_module_id where id = c.id;
  for v in select * from public.hosted_videos where live_class_id = c.id loop
    perform app.publish_recording(v);
  end loop;
end $$;

revoke execute on function app.managed_video(uuid), app.publish_recording(public.hosted_videos), public.can_host_video(uuid, uuid),
  public.start_hosted_video(uuid, text, uuid, uuid), public.finish_hosted_video(uuid, int, int, int, timestamptz),
  public.trim_hosted_video(uuid, int, int), public.remove_hosted_video(uuid), public.set_recording_module(uuid, uuid)
  from public, anon;
grant execute on function public.can_host_video(uuid, uuid), public.start_hosted_video(uuid, text, uuid, uuid),
  public.finish_hosted_video(uuid, int, int, int, timestamptz), public.trim_hosted_video(uuid, int, int),
  public.remove_hosted_video(uuid), public.set_recording_module(uuid, uuid) to authenticated;
