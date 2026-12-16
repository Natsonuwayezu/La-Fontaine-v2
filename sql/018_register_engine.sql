-- 018  Register engine: one set of rules for the class register (Welcoming tests, Midterm, End of term, Annual).
-- The report cards and the parent portal will use the same functions, so the three can never disagree.
-- Run on the clone AFTER 015. It adds functions only; it changes no data.
--
-- The rules (decided earlier, written here once):
--  1. Test column = every assessment type except Exam and Final Exam. Exam column = Exam and Final Exam. Welcoming Tests count in the Test column of term and annual registers (same as the parent portal).
--  2. A mark = (sum of the learner's scores) / (sum of those assessments' maximums) x the subject's maximum from the YEAR's report profile.
--  3. Only saved marks count. Absent, excused and missing are never zero. A subject counts out of the maximums of the parts the learner actually has (test and/or exam).
--  4. Non-core subject with an exam mark but no test mark: the exam is copied into the test column, flagged with a star.
--  5. Midterm and Welcoming registers: core subjects only, using the profile's midterm maximum; a subject nobody has a mark for is left out.
--  6. Positions: highest first, ties share a position. Only learners with marks in the period are ranked.
--  7. Annual: a term counts for a learner only if he has marks in it. The annual position is among the learners who sat the last term of the year.
begin;

create or replace function _reg_grade(p_year bigint, p_pct numeric) returns text
language sql stable security definer set search_path = public, extensions as $$
  select case when p_pct is null then '—' else coalesce(
    (select grade from _grading_scale
      where year_id = coalesce((select year_id from _grading_scale where year_id = p_year limit 1), (select min(year_id) from _grading_scale))
        and min_pct <= p_pct order by min_pct desc limit 1), 'F') end
$$;

-- everyone who belongs in this class register: enrolled that year, or holding a mark in one of its assessments
create or replace function _reg_roster(p_year bigint, p_class bigint) returns table (student_id bigint, code text, name text, gender text, status text)
language sql stable security definer set search_path = public, extensions as $$
  select s.id, s.student_code, s.last_name || ' ' || s.first_name, s.gender, s.status
    from _students s
   where s.deleted_at is null and (
         exists (select 1 from _enrollments e where e.student_id = s.id and e.class_id = p_class and e.year_id = p_year)
      or exists (select 1 from _marks m join _assessments a on a.id = m.assessment_id where m.student_id = s.id and a.class_id = p_class and a.year_id = p_year))
$$;

-- one learner, one report-profile subject, one term: the test and exam marks (already scaled to the profile's maximums)
create or replace function _reg_term_rows(p_year bigint, p_class bigint, p_term bigint)
returns table (student_id bigint, profile_id bigint, test numeric, exam numeric, star boolean, test_max numeric, exam_max numeric)
language sql stable security definer set search_path = public, extensions as $$
  with prof as (
    select p.* from _subject_profiles p
     where p.year_id = p_year and p.report_group = (select report_group from _class_years where class_id = p_class and year_id = p_year)),
  agg as (
    select m.student_id, p.id as pid, case when ty.kind = 'exam' then 'exam' else 'test' end as k, sum(m.score) as raw, sum(a.max_score) as mx
      from _assessments a
      join _assessment_types ty on ty.id = a.type_id
      join prof p on a.subject_id = any (p.source_subject_ids)
      join _marks m on m.assessment_id = a.id and m.status = 'present' and m.score is not null
     where a.year_id = p_year and a.class_id = p_class and a.term_id = p_term
     group by 1, 2, 3),
  piv as (
    select pid, student_id, max(case when k = 'test' then raw / nullif(mx, 0) end) as tp, max(case when k = 'exam' then raw / nullif(mx, 0) end) as ep
      from agg group by 1, 2)
  select v.student_id, v.pid,
         case when v.tp is not null then v.tp * p.test_max when not p.is_core and v.ep is not null then v.ep * p.test_max end,
         case when v.ep is not null then v.ep * p.exam_max end,
         (v.tp is null and not p.is_core and v.ep is not null),
         p.test_max, p.exam_max
    from piv v join prof p on p.id = v.pid
$$;

-- what the page offers: years, terms, and the classes this person may open
create or replace function _register_options(p_year bigint default null) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare y bigint := _p_year(p_year); r text := _role();
begin
  if r not in ('super_admin', 'admin', 'teacher') then raise exception 'NOT_ALLOWED: this page is for teachers and administrators'; end if;
  return jsonb_build_object(
    'role', r,
    'year', (select jsonb_build_object('id', id, 'name', name, 'active', is_active) from _years where id = y),
    'years', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'active', is_active) order by id desc) from _years), '[]'::jsonb),
    'terms', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'number', t.term_number, 'status', t.status) order by t.term_number) from _terms t where t.year_id = y), '[]'::jsonb),
    'classes', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', _p_class_name(c.id, y), 'level', c.level, 'group', cy.report_group) order by c.sort_order)
                           from _classes c join _class_years cy on cy.class_id = c.id and cy.year_id = y
                          where c.is_active and (r in ('super_admin', 'admin') or cy.teacher_id = _caller_id())), '[]'::jsonb));
end $$;

create or replace function _register(p_year bigint, p_class bigint, p_kind text, p_term bigint default null) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare y bigint := _p_year(p_year); grp text; lvl text; res jsonb; tname text; mids text[] := array['mid-term', 'midterm', 'mid term'];
begin
  if _role() not in ('super_admin', 'admin', 'teacher') then raise exception 'NOT_ALLOWED: this page is for teachers and administrators'; end if;
  if _role() = 'teacher' and not exists (select 1 from _class_years where class_id = p_class and year_id = y and teacher_id = _caller_id()) then
    raise exception 'NOT_ALLOWED: only the class teacher can open the register of a class'; end if;
  if p_kind not in ('welcoming', 'midterm', 'term', 'annual') then raise exception 'BAD_INPUT: unknown register'; end if;
  select cy.report_group, c.level into grp, lvl from _class_years cy join _classes c on c.id = cy.class_id where cy.class_id = p_class and cy.year_id = y;
  if grp is null then raise exception 'NOT_FOUND: this class does not run in this year'; end if;
  if p_kind = 'welcoming' and lower(lvl) = 'nursery' then raise exception 'NOT_FOUND: Welcoming tests exist for primary classes only'; end if;
  if p_kind <> 'annual' then
    select name into tname from _terms where id = p_term and year_id = y;
    if tname is null then raise exception 'NOT_FOUND: choose a term of this year'; end if;
  end if;

  if p_kind in ('midterm', 'welcoming') then
    with prof as (select * from _subject_profiles where year_id = y and report_group = grp and is_core and midterm_max is not null),
    agg as (
      select m.student_id, p.id as pid, sum(m.score) as raw, sum(a.max_score) as mx
        from _assessments a
        join _assessment_types ty on ty.id = a.type_id and (case when p_kind = 'welcoming' then ty.kind = 'welcoming' else lower(trim(ty.name)) = any (mids) end)
        join prof p on a.subject_id = any (p.source_subject_ids)
        join _marks m on m.assessment_id = a.id and m.status = 'present' and m.score is not null
       where a.year_id = y and a.class_id = p_class and a.term_id = p_term
       group by 1, 2),
    subs as (select p.* from prof p where p.id in (select pid from agg)),
    cell as (select a.student_id, a.pid, a.raw / a.mx * p.midterm_max as mark, p.midterm_max as mx from agg a join subs p on p.id = a.pid),
    per as (select student_id, sum(mark) as tot, sum(mx) as mxs from cell group by 1),
    rk as (select student_id, tot, mxs, tot / mxs * 100 as pct, rank() over (order by tot / mxs desc) as r from per where mxs > 0)
    select jsonb_build_object(
      'subjects', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.display_name, 'max', p.midterm_max) order by p.sort_order) from subs p), '[]'::jsonb),
      'learners', coalesce((select jsonb_agg(jsonb_build_object('student_id', r.student_id, 'code', r.code, 'name', r.name, 'gender', r.gender, 'status', r.status,
              'cells', coalesce((select jsonb_object_agg(c.pid::text, jsonb_build_object('mark', round(c.mark, 1), 'max', c.mx, 'pct', round(c.mark / c.mx * 100, 1))) from cell c where c.student_id = r.student_id), '{}'::jsonb),
              'total', round(k.tot, 1), 'max', k.mxs, 'pct', round(k.pct, 1), 'grade', _reg_grade(y, k.pct), 'rank', k.r) order by k.r, r.name)
          from _reg_roster(y, p_class) r join rk k on k.student_id = r.student_id), '[]'::jsonb),
      'class_size', (select count(*) from rk)) into res;

  elsif p_kind = 'term' then
    with rws as (select * from _reg_term_rows(y, p_class, p_term)),
    prof as (select p.* from _subject_profiles p where p.year_id = y and p.report_group = grp and p.id in (select profile_id from rws)),
    cell as (select r.student_id, r.profile_id as pid, r.test, r.exam, r.star, coalesce(r.test, 0) + coalesce(r.exam, 0) as tot,
                    (case when r.test is not null then r.test_max else 0 end) + (case when r.exam is not null then r.exam_max else 0 end) as smax
               from rws r where r.test is not null or r.exam is not null),
    per as (select student_id, sum(tot) as tot, sum(smax) as mxs from cell group by 1),
    rk as (select student_id, tot, mxs, tot / mxs * 100 as pct, rank() over (order by tot / mxs desc) as r from per where mxs > 0)
    select jsonb_build_object(
      'subjects', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.display_name, 'test_max', p.test_max, 'exam_max', p.exam_max, 'is_core', p.is_core) order by p.sort_order) from prof p), '[]'::jsonb),
      'learners', coalesce((select jsonb_agg(jsonb_build_object('student_id', r.student_id, 'code', r.code, 'name', r.name, 'gender', r.gender, 'status', r.status,
              'cells', coalesce((select jsonb_object_agg(c.pid::text, jsonb_build_object('test', round(c.test, 1), 'exam', round(c.exam, 1), 'star', c.star, 'total', round(c.tot, 1), 'max', c.smax, 'pct', round(c.tot / c.smax * 100, 1))) from cell c where c.student_id = r.student_id), '{}'::jsonb),
              'total', round(k.tot, 1), 'max', k.mxs, 'pct', round(k.pct, 1), 'grade', _reg_grade(y, k.pct), 'rank', k.r) order by k.r, r.name)
          from _reg_roster(y, p_class) r join rk k on k.student_id = r.student_id), '[]'::jsonb),
      'class_size', (select count(*) from rk)) into res;

  else  -- annual
    with tm as (select id, term_number from _terms where year_id = y),
    tr as (select t.term_number as tn, r.* from tm t cross join lateral _reg_term_rows(y, p_class, t.id) r),
    prof as (select p.* from _subject_profiles p where p.year_id = y and p.report_group = grp and p.id in (select profile_id from tr)),
    cell as (select r.tn, r.student_id, r.profile_id as pid, r.test, r.exam, r.star, coalesce(r.test, 0) + coalesce(r.exam, 0) as tot,
                    (case when r.test is not null then r.test_max else 0 end) + (case when r.exam is not null then r.exam_max else 0 end) as smax
               from tr r where r.test is not null or r.exam is not null),
    sub_ann as (select student_id, pid, sum(coalesce(test, 0)) as t, sum(coalesce(exam, 0)) as e, sum(tot) as tot, sum(smax) as mx from cell group by 1, 2),
    term_tot as (select tn, student_id, sum(tot) as tot, sum(smax) as mx from cell group by 1, 2),
    term_rk as (select tn, student_id, tot, mx, rank() over (partition by tn order by tot / mx desc) as r, count(*) over (partition by tn) as n from term_tot where mx > 0),
    ann as (select student_id, sum(tot) as tot, sum(mx) as mx from term_tot group by 1),
    lastt as (select max(tn) as tn from term_tot),
    ann_rk as (select a.student_id, a.tot, a.mx, rank() over (order by a.tot / a.mx desc) as r, count(*) over () as n
                 from ann a where a.mx > 0 and a.student_id in (select student_id from term_tot where tn = (select tn from lastt)))
    select jsonb_build_object(
      'subjects', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.display_name, 'test_max', p.test_max, 'exam_max', p.exam_max, 'is_core', p.is_core) order by p.sort_order) from prof p), '[]'::jsonb),
      'terms', coalesce((select jsonb_agg(jsonb_build_object('number', z.tn, 'size', (select count(*) from term_rk x where x.tn = z.tn)) order by z.tn) from (select distinct tn from term_tot) z), '[]'::jsonb),
      'learners', coalesce((select jsonb_agg(jsonb_build_object('student_id', r.student_id, 'code', r.code, 'name', r.name, 'gender', r.gender, 'status', r.status,
              'cells', coalesce((select jsonb_object_agg(sa.pid::text, jsonb_build_object(
                          'annual', jsonb_build_object('test', round(sa.t, 1), 'exam', round(sa.e, 1), 'total', round(sa.tot, 1), 'max', sa.mx, 'pct', round(sa.tot / sa.mx * 100, 1)),
                          't', coalesce((select jsonb_object_agg(c.tn::text, jsonb_build_object('test', round(c.test, 1), 'exam', round(c.exam, 1), 'star', c.star, 'total', round(c.tot, 1), 'max', c.smax, 'pct', round(c.tot / c.smax * 100, 1)))
                                           from cell c where c.student_id = sa.student_id and c.pid = sa.pid), '{}'::jsonb)))
                         from sub_ann sa where sa.student_id = r.student_id), '{}'::jsonb),
              'terms', coalesce((select jsonb_object_agg(tt.tn::text, jsonb_build_object('total', round(tt.tot, 1), 'max', tt.mx, 'pct', round(tt.tot / tt.mx * 100, 1), 'rank', tk.r, 'size', tk.n))
                                   from term_tot tt left join term_rk tk on tk.tn = tt.tn and tk.student_id = tt.student_id where tt.student_id = r.student_id and tt.mx > 0), '{}'::jsonb),
              'total', round(a.tot, 1), 'max', a.mx, 'pct', round(a.tot / nullif(a.mx, 0) * 100, 1), 'grade', _reg_grade(y, a.tot / nullif(a.mx, 0) * 100),
              'rank', ak.r, 'class_size', ak.n) order by ak.r nulls last, r.name)
          from _reg_roster(y, p_class) r join ann a on a.student_id = r.student_id left join ann_rk ak on ak.student_id = r.student_id), '[]'::jsonb),
      'class_size', (select count(*) from ann_rk)) into res;
  end if;

  return res || jsonb_build_object('meta', jsonb_build_object(
    'kind', p_kind, 'year_id', y, 'year_name', (select name from _years where id = y), 'class_id', p_class, 'class_name', _p_class_name(p_class, y),
    'term_id', p_term, 'term_name', tname, 'group', grp, 'level', lvl, 'lang', case when lower(lvl) = 'nursery' then 'fr' else 'en' end,
    'scale', coalesce((select jsonb_agg(jsonb_build_object('grade', grade, 'min', min_pct, 'description', description) order by min_pct desc)
                         from _grading_scale where year_id = coalesce((select year_id from _grading_scale where year_id = y limit 1), (select min(year_id) from _grading_scale))), '[]'::jsonb)));
end $$;

grant execute on function _reg_grade(bigint, numeric), _reg_roster(bigint, bigint), _reg_term_rows(bigint, bigint, bigint), _register_options(bigint), _register(bigint, bigint, text, bigint) to anon, authenticated;

commit;
notify pgrst, 'reload schema';
select 'ok: 018_register_engine' as result;
