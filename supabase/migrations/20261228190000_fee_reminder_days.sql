-- Each institute chooses on which days fee reminders go out. The defaults are the days used until now.
alter table public.institute_settings
  add column fee_reminder_days_before integer[] not null default '{3}',
  add column fee_reminder_days_after integer[] not null default '{1,7}',
  add constraint fee_reminder_days_before_check check (cardinality(fee_reminder_days_before) <= 5
    and array_position(fee_reminder_days_before, null) is null
    and 0 <= all (fee_reminder_days_before) and 60 >= all (fee_reminder_days_before)),
  add constraint fee_reminder_days_after_check check (cardinality(fee_reminder_days_after) <= 5
    and array_position(fee_reminder_days_after, null) is null
    and 1 <= all (fee_reminder_days_after) and 90 >= all (fee_reminder_days_after));
grant update (fee_reminder_days_before, fee_reminder_days_after) on public.institute_settings to authenticated;

-- A key now names its day, so earlier reminders are not sent again.
update public.notifications set dedupe_key = dedupe_key || ':3' where dedupe_key ~ '^fee-due:[0-9a-f-]{36}$';
update public.notifications set dedupe_key = regexp_replace(dedupe_key, ':2$', ':7')
  where dedupe_key ~ '^fee-overdue:[0-9a-f-]{36}:2$';

-- Sends one reminder for each installment and chosen day. A day missed by the job is made up within three days.
create or replace function app.send_fee_reminders()
returns void language plpgsql security definer set search_path = '' as $$
declare v record;
begin
  for v in
    select d.*, r.chosen from (
      select b.institute_id, b.invoice_id, b.installment_id, b.outstanding, b.due_on, i.enrollment_id, i.invoice_no, i.currency,
        b.due_on - app.today(b.institute_id) as days, s.fee_reminder_days_before, s.fee_reminder_days_after
      from public.installment_balances b join public.student_invoices i on i.id = b.invoice_id
      join public.institute_settings s on s.institute_id = b.institute_id
      where b.outstanding > 0 and b.due_on between app.today(b.institute_id) - 93 and app.today(b.institute_id) + 60
    ) d cross join lateral (
      select case when d.days >= 0
        then (select min(x) from unnest(d.fee_reminder_days_before) x where x between d.days and d.days + 3)
        else (select max(x) from unnest(d.fee_reminder_days_after) x where x between -d.days - 3 and -d.days) end as chosen
    ) r
    where r.chosen is not null
  loop
    perform app.notify(v.institute_id, app.family_accounts(array[v.enrollment_id]), 'fee',
      format(case when v.days >= 0 then '%s %s is due on %s' else '%s %s is overdue since %s' end,
        v.currency, v.outstanding, to_char(v.due_on, 'DD Mon YYYY')),
      'Invoice ' || v.invoice_no, '/fees/' || v.invoice_id,
      case when v.days >= 0 then 'fee-due:' else 'fee-overdue:' end || v.installment_id || ':' || v.chosen);
  end loop;
end $$;
