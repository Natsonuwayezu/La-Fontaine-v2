-- 033  SECURITY FIX: a caller with no valid sign-in must never pass a role check.
-- Before this, _role() returned NULL for someone with no session, and "NULL not in (...)" is not true, so many
-- "if _role() not in (...) then raise" checks let that caller through (finance totals, receipts and others could be read
-- with only the public key). _role() now returns 'none', which fails every role check. Run this FIRST, on every database that has stages 3 to 10.
begin;
create or replace function _role() returns text
language sql stable security definer set search_path = public, extensions as $$
  select coalesce((_caller_session()).role, 'none')
$$;
commit;
notify pgrst, 'reload schema';
select 'ok: 033_role_never_null' as result;
