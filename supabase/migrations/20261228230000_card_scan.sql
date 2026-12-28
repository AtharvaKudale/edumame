-- Turns the code of an ID card into the student's place on an attendance sheet.
-- Only someone who may take attendance for the class gets an answer.
create function public.scan_student_card(p_token uuid, p_batch_id uuid, p_subject_id uuid, p_held_on date)
returns uuid language plpgsql stable security definer set search_path = '' as $$
declare
  v_institute uuid;
  v_card public.student_cards;
  v_enrollment uuid;
begin
  select institute_id into v_institute from public.batches where id = p_batch_id;
  if v_institute is null or not (app.has(v_institute, 'attendance.record')
      or app.teaches(p_batch_id, p_subject_id, 'attendance.record')) then
    perform app.fail('not_permitted');
  end if;
  select * into v_card from public.student_cards where token = p_token and institute_id = v_institute;
  if not found then
    perform app.fail('not_found', 'This card is not known');
  end if;
  if v_card.revoked_at is not null then
    perform app.fail('invalid_state', 'This card is blocked');
  end if;
  if v_card.valid_until < app.today(v_institute) then
    perform app.fail('invalid_state', 'This card has expired');
  end if;
  select id into v_enrollment from public.enrollments
    where student_id = v_card.student_id and batch_id = p_batch_id
      and enrolled_on <= p_held_on and (ended_on is null or ended_on >= p_held_on);
  if v_enrollment is null then
    perform app.fail('invalid_input', 'This student is not in the class');
  end if;
  return v_enrollment;
end $$;
revoke execute on function public.scan_student_card(uuid, uuid, uuid, date) from public, anon;
grant execute on function public.scan_student_card(uuid, uuid, uuid, date) to authenticated;
