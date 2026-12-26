-- 050  Class lists are exact for the period: a learner appears in a class list for a term only if he was in that class then.
-- A learner who joined in Term 3 does not appear in Term 1 or Term 2 of the same year, and last year's lists never show this year's new learners.
-- A learner always appears in a period in which he has marks in that class (so nothing that was entered is ever hidden).
-- Safe to run more than once. Run after 049. Nothing is deleted.
begin;

-- Was this learner in this class during this term?
--   * he holds a mark in that class, year and term  -> yes (the data decides)
--   * no enrolment in that class and year, or he has left -> no
--   * otherwise yes if he had joined by the end of the term. A join date outside the year (an old default date) counts as the start of the year.
create or replace function _roster_ok(p_student bigint, p_class bigint, p_year bigint, p_term bigint) returns boolean
language plpgsql stable security definer set search_path = public, extensions as $$
declare e record; t record; y record; join_on date;
begin
  if p_term is not null and exists (select 1 from _marks m join _assessments a on a.id = m.assessment_id
       where m.student_id = p_student and a.class_id = p_class and a.year_id = p_year and a.term_id = p_term) then return true; end if;
  select * into e from _enrollments where student_id = p_student and year_id = p_year and class_id = p_class;
  if not found or e.status = 'left' then return false; end if;
  if p_term is null then return true; end if;
  select * into t from _terms where id = p_term;
  select start_date, end_date into y from _years where id = p_year;
  join_on := case when e.enrolled_on between y.start_date and y.end_date then e.enrolled_on else y.start_date end;
  return t.end_date is null or join_on <= t.end_date;
end $$;

-- The register roster for one term (the two-argument version, for a whole year, stays as it was).
create or replace function _reg_roster(p_year bigint, p_class bigint, p_term bigint) returns table (student_id bigint, code text, name text, gender text, status text)
language sql stable security definer set search_path = public, extensions as $$
  select r.student_id, r.code, r.name, r.gender, r.status from _reg_roster(p_year, p_class) r where p_term is null or _roster_ok(r.student_id, p_class, p_year, p_term)
$$;
grant execute on function _roster_ok(bigint, bigint, bigint, bigint), _reg_roster(bigint, bigint, bigint) to anon, authenticated;

-- Put the new rule into every function that builds a class list. Each change is "find this exact text, put that text".
-- A function that does not contain the text is left alone; the notice tells you how many functions were changed.
do $do$
declare r record; d text; n int := 0; pats text[][] := array[
  -- marks sheet / marks grid: "is this learner in the class"
  array[$a$exists (select 1 from _enrollments e where e.student_id = s.id and e.class_id = a.class_id and e.year_id = a.year_id and e.status <> 'left')$a$,
        $b$_roster_ok(s.id, a.class_id, a.year_id, a.term_id)$b$, ''],
  array[$a$exists (select 1 from _enrollments e where e.student_id = s.id and e.class_id = p_class and e.year_id = y and e.status <> 'left')$a$,
        $b$_roster_ok(s.id, p_class, y, p_term)$b$, 'p_term'],
  -- who may enter marks for an assessment
  array[$a$join _enrollments e on e.class_id = a.class_id and e.year_id = a.year_id and e.status <> 'left'$a$,
        $b$join _enrollments e on e.class_id = a.class_id and e.year_id = a.year_id and _roster_ok(e.student_id, e.class_id, e.year_id, a.term_id)$b$, ''],
  -- class register: the learners listed for a term
  array[$a$from _reg_roster(y, p_class) r join rk k$a$,
        $b$from _reg_roster(y, p_class, case when p_kind = 'annual' then null else p_term end) r join rk k$b$, 'p_kind']
]; i int;
begin
  for r in select p.oid, p.proname from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace where ns.nspname = 'public' and p.proname like '\_%' escape '\' loop
    d := pg_get_functiondef(r.oid);
    for i in 1 .. array_length(pats, 1) loop
      if position(pats[i][1] in d) > 0 and (pats[i][3] = '' or position(pats[i][3] in d) > 0) then
        d := replace(d, pats[i][1], pats[i][2]); n := n + 1;
        execute d; d := pg_get_functiondef(r.oid);
      end if;
    end loop;
  end loop;
  raise notice 'term rosters: % change(s) applied', n;
end $do$;

commit;
notify pgrst, 'reload schema';
select 'ok: 050_term_rosters' as result;
