-- 046  The annual report card ticks its two decision boxes by itself.
--   First decision : promoted (reached the class promotion mark) or second sitting (did not).
--   Final decision : promoted (passed on the first count, or passed the second sitting) or repeated (failed it, or kept back by the administrator).
--                    It stays empty while the second sitting is still waiting for marks.
-- Only the extras function changes: it now also returns "decisions", keyed by student code.
create or replace function _report_card_extras(p_year bigint default null, p_class bigint default null) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare y bigint := _p_year(p_year); res jsonb;
begin
  if _role() not in ('super_admin', 'admin') then raise exception 'NOT_ALLOWED: report cards are printed by administrators'; end if;
  select jsonb_build_object(
    'headmaster', coalesce((select nullif(trim(value), '') from _settings where key = 'report_headmaster'),
                           (select nullif(trim(value), '') from _settings where key = 'report_footer_line2'), ''),
    'portal_url', coalesce((select nullif(trim(value), '') from _settings where key = 'portal_url'), 'https://qr-verify.ecoleslafontaine.com'),
    'school', jsonb_build_object(
      'name',     coalesce((select value from _settings where key = 'school_name'), 'ECOLE LA FONTAINE'),
      'motto',    coalesce((select value from _settings where key = 'school_motto'), 'WE EXCEL'),
      'location', coalesce((select value from _settings where key = 'school_location'), 'Rubavu, Rwanda')),
    'tokens', coalesce((select jsonb_object_agg(t.student_code, t.token)
                          from student_qr_tokens t
                          join _reg_roster(y, p_class) r on r.code = t.student_code
                         where p_class is not null), '{}'::jsonb),
    'decisions', case when p_class is null then '{}'::jsonb else coalesce((
        select jsonb_object_agg(l.code, jsonb_build_object(
                 'first', case when l.decision = 'waiting_marks' or rl.pass_pct is null then null
                               when l.annual_pct >= rl.pass_pct then 'promoted' else 'second_sitting' end,
                 'final', case l.decision when 'promote' then 'promoted' when 'promote_resit' then 'promoted' when 'repeat' then 'repeated' else null end,
                 'resit_avg', l.resit_avg))
          from _promo_learners(y, p_class) l
          left join _promotion_rules rl on rl.year_id = y and rl.class_id = p_class), '{}'::jsonb) end
  ) into res;
  return res;
end $$;
grant execute on function _report_card_extras(bigint, bigint) to anon, authenticated;
notify pgrst, 'reload schema';
select 'ok: 046_card_decisions' as result;
