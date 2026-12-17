-- 022  Rankings and Statistics (administrator and super administrator).
-- Everything is calculated here from the register engine (018), so these pages agree with the class registers and the report cards.
--  _rank_data(year, kind, term)    one entry per class: learners (name, %, grade, position), subject averages, pass/fail, boys/girls, plus a term trend
--  _stats_completion(year, term)   per teacher: assessments created and how many marks are filled in
begin;

create or replace function _rank_data(p_year bigint default null, p_kind text default 'term', p_term bigint default null) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare
  y bigint := _p_year(p_year); c record; t record; r jsonb; tr jsonb;
  out jsonb := '[]'::jsonb; trend jsonb := '[]'::jsonb; tmap jsonb; tkind text;
begin
  if _role() not in ('super_admin', 'admin') then raise exception 'NOT_ALLOWED: this page is for administrators'; end if;
  if p_kind not in ('welcoming', 'midterm', 'term', 'annual') then raise exception 'BAD_INPUT: unknown report kind'; end if;
  if p_kind <> 'annual' and p_term is null then raise exception 'BAD_INPUT: choose a term'; end if;
  tkind := case when p_kind = 'annual' then 'term' else p_kind end;

  for c in select cl.id, cl.level from _classes cl join _class_years cy on cy.class_id = cl.id and cy.year_id = y where cl.is_active order by cl.sort_order loop
    begin
      r := _register(y, c.id, p_kind, p_term);
    exception when others then
      continue;                                  -- e.g. Welcoming tests do not exist for Nursery
    end;
    if jsonb_array_length(r->'learners') = 0 then continue; end if;

    out := out || jsonb_build_array(jsonb_build_object(
      'class_id', c.id, 'name', r->'meta'->>'class_name', 'level', c.level, 'lang', r->'meta'->>'lang',
      'learners', (select coalesce(jsonb_agg((l - 'cells' - 'student_id') order by (l->>'rank')::int nulls last, l->>'name'), '[]'::jsonb) from jsonb_array_elements(r->'learners') l),
      'subjects', (select coalesce(jsonb_agg(jsonb_build_object('id', s->>'id', 'name', s->>'name', 'core', coalesce((s->>'is_core')::boolean, true),
                     'avg', (select round(avg(coalesce(l->'cells'->(s->>'id')->>'pct', l->'cells'->(s->>'id')->'annual'->>'pct')::numeric), 1)
                               from jsonb_array_elements(r->'learners') l where l->'cells'->(s->>'id') is not null),
                     'n', (select count(*) from jsonb_array_elements(r->'learners') l where l->'cells'->(s->>'id') is not null)) ), '[]'::jsonb)
                   from jsonb_array_elements(r->'subjects') s)));

    -- term trend for this class (averages of the learners' percentages, term by term)
    tmap := '{}'::jsonb;
    for t in select id, term_number from _terms where year_id = y order by term_number loop
      begin
        tr := _register(y, c.id, tkind, t.id);
        if jsonb_array_length(tr->'learners') > 0 then
          tmap := tmap || jsonb_build_object(t.term_number::text, (select round(avg((l->>'pct')::numeric), 1) from jsonb_array_elements(tr->'learners') l where l->>'pct' is not null));
        end if;
      exception when others then null;
      end;
    end loop;
    trend := trend || jsonb_build_array(jsonb_build_object('class_id', c.id, 'terms', tmap));
  end loop;

  return jsonb_build_object(
    'year', (select jsonb_build_object('id', id, 'name', name, 'active', is_active) from _years where id = y),
    'kind', p_kind, 'term_id', p_term, 'term_name', (select name from _terms where id = p_term),
    'pass_mark', 50, 'classes', out, 'trend', trend,
    'scale', coalesce((select jsonb_agg(jsonb_build_object('grade', grade, 'min', min_pct) order by min_pct desc) from _grading_scale
                        where year_id = coalesce((select year_id from _grading_scale where year_id = y limit 1), (select min(year_id) from _grading_scale))), '[]'::jsonb));
end $$;

create or replace function _stats_completion(p_year bigint default null, p_term bigint default null) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare y bigint := _p_year(p_year);
begin
  if _role() not in ('super_admin', 'admin') then raise exception 'NOT_ALLOWED: this page is for administrators'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('teacher_id', x.teacher_id, 'name', x.name, 'classes', x.classes, 'assessments', x.assessments,
                                        'expected', x.expected, 'filled', x.filled,
                                        'pct', case when x.expected > 0 then round(least(x.filled::numeric / x.expected * 100, 100), 0) end) order by x.name)
    from (
      select u.id as teacher_id, u.name,
             count(distinct tg.class_id) as classes,
             count(a.id) as assessments,
             coalesce(sum((select count(*) from _enrollments e where e.class_id = a.class_id and e.year_id = a.year_id and e.status <> 'left')), 0) as expected,
             coalesce(sum((select count(*) from _marks m where m.assessment_id = a.id)), 0) as filled
        from _teaching tg
        join _users u on u.id = tg.teacher_id
        left join _assessments a on a.year_id = tg.year_id and a.class_id = tg.class_id and a.subject_id = tg.subject_id and (p_term is null or a.term_id = p_term)
       where tg.year_id = y and u.is_active
       group by u.id, u.name) x), '[]'::jsonb);
end $$;

grant execute on function _rank_data(bigint, text, bigint), _stats_completion(bigint, bigint) to anon, authenticated;

commit;
notify pgrst, 'reload schema';
select 'ok: 022_rankings_statistics' as result;
