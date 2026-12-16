-- 021  Report cards: what the printed card needs besides the marks (school header, headmaster, QR links) and a print log.
-- Run on the clone AFTER 018. It adds two functions only; it changes no data.
-- The marks themselves come from _register (018), so the card always agrees with the class register.
begin;

-- Administrators only. QR links are the keys to the parent portal, so teachers and accountants never receive them.
create or replace function _report_card_extras(p_year bigint default null, p_class bigint default null) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare y bigint := _p_year(p_year); res jsonb;
begin
  if _role() not in ('super_admin', 'admin') then raise exception 'NOT_ALLOWED: report cards are printed by administrators'; end if;
  select jsonb_build_object(
    -- the name under "Headmaster" on every card: setting report_headmaster, else the footer line the old system used
    'headmaster', coalesce((select nullif(trim(value), '') from _settings where key = 'report_headmaster'),
                           (select nullif(trim(value), '') from _settings where key = 'report_footer_line2'), ''),
    -- the QR code opens <portal_url>/?t=<token>; set the setting portal_url if the address ever changes
    'portal_url', coalesce((select nullif(trim(value), '') from _settings where key = 'portal_url'), 'https://qr-verify.ecoleslafontaine.com'),
    'school', jsonb_build_object(
      'name',     coalesce((select value from _settings where key = 'school_name'), 'ECOLE LA FONTAINE'),
      'motto',    coalesce((select value from _settings where key = 'school_motto'), 'WE EXCEL'),
      'location', coalesce((select value from _settings where key = 'school_location'), 'Rubavu, Rwanda')),
    'tokens', coalesce((select jsonb_object_agg(t.student_code, t.token)
                          from student_qr_tokens t
                          join _reg_roster(y, p_class) r on r.code = t.student_code
                         where p_class is not null), '{}'::jsonb)
  ) into res;
  return res;
end $$;

-- Printing is recorded: who printed which cards, for which class and period.
create or replace function _report_cards_log(p_year bigint, p_class bigint, p_kind text, p_term bigint, p_count int, p_scope text default 'class') returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if _role() not in ('super_admin', 'admin') then raise exception 'NOT_ALLOWED: report cards are printed by administrators'; end if;
  insert into _audit_log (user_id, role, action, entity, entity_id, detail)
  values (_caller_id(), _role(), 'report_cards_printed', '_class_years', p_class::text,
          jsonb_build_object('year_id', p_year, 'kind', p_kind, 'term_id', p_term, 'cards', p_count, 'scope', p_scope));
end $$;

grant execute on function _report_card_extras(bigint, bigint), _report_cards_log(bigint, bigint, text, bigint, int, text) to anon, authenticated;

commit;
notify pgrst, 'reload schema';
select 'ok: 021_report_cards' as result;
