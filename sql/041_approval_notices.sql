-- 041  Approvals: bell notices. A new request tells every active super administrator; a decision tells the person who asked.
-- Run after 009 and 038. Safe to run twice. Changes no data, only adds two triggers.
begin;
set search_path = public, extensions;

create or replace function _edit_request_notice() returns trigger language plpgsql security definer set search_path = public, extensions as $$
declare u record; who text;
begin
  if tg_op = 'INSERT' then
    select name into who from _users where id = new.requested_by;
    for u in select id from _users us where us.is_active and (us.role = 'super_admin' or exists (select 1 from _user_roles r where r.user_id = us.id and r.role = 'super_admin')) loop
      perform _notify(u.id, 'Approval needed', coalesce(who, 'Someone') || ' asks to change: ' || new.target_label, '#/approvals', 'approval');
    end loop;
  elsif tg_op = 'UPDATE' and old.status = 'pending' and new.status in ('approved', 'rejected') then
    perform _notify(new.requested_by,
      case new.status when 'approved' then 'Your change was approved' else 'Your change was refused' end,
      new.target_label || case when new.status = 'rejected' and coalesce(new.decision_note, '') <> '' then '. Reason: ' || new.decision_note else '' end,
      '#/approvals', 'approval');
  end if;
  return null;
end $$;
revoke all on function _edit_request_notice() from public, anon, authenticated;

drop trigger if exists trg_edit_request_notice on _edit_requests;
create trigger trg_edit_request_notice after insert or update of status on _edit_requests for each row execute function _edit_request_notice();

commit;
notify pgrst, 'reload schema';
select 'ok: 041_approval_notices' as result;
