-- 049  Marks entry rebuilt, and learner names written first name first.
--
--  A. Names: every learner name shown or sorted by the database now reads  FIRST NAME + LAST NAME  (for example
--     NKUSI CHANCE BRIELLA, not BRIELLA NKUSI CHANCE). The block below finds every function already installed that
--     builds a learner name the old way, rewrites it and installs it again. It touches only learner names (aliases s and st);
--     guardian names are left alone. Safe to run twice: the second run finds nothing to change.
--  B. _marks_prepare : what the new Marks entry needs for one term, class and subject (default maxima, existing assessments, grading scale).
--  C. _marks_roster  : the learners of a class, for an assessment that does not exist yet.
--  D. _marks_submit  : create the assessment (when new) and save every mark in ONE step, so nothing is half done.
begin;

-- ───────── A. names, first name first ─────────
do $$
declare r record; d text; n text; patched int := 0;
begin
  for r in
    select p.oid, p.proname from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
     where ns.nspname = 'public' and p.prokind = 'f'
       and (p.prosrc ~* '\m(s|st)\.last_name\s*\|\|\s*'' ''\s*\|\|\s*(s|st)\.first_name'
         or p.prosrc ~* 'order by[^;]*\m(s|st)\.last_name\s*,\s*(s|st)\.first_name'
         or p.prosrc ~* 'else lower\(s\.last_name\) end')
  loop
    d := pg_get_functiondef(r.oid);
    n := regexp_replace(d, '\m(s|st)\.last_name(\s*\|\|\s*'' ''\s*\|\|\s*)(s|st)\.first_name', '\3.first_name\2\1.last_name', 'gi');
    n := regexp_replace(n, '(order by[^;]*?)\m(s|st)\.last_name(\s*,\s*)(s|st)\.first_name', '\1\4.first_name\3\2.last_name', 'gi');
    n := regexp_replace(n, 'else lower\(s\.last_name\) end', 'else lower(s.first_name) end', 'gi');
    if n <> d then execute n; patched := patched + 1; end if;
  end loop;
  raise notice '049: % function(s) now write learner names first name first', patched;
end $$;

-- ───────── B. what Marks entry needs for one term, class and subject ─────────
create or replace function _marks_prepare(p_year bigint, p_term bigint, p_class bigint, p_subject bigint) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare y bigint := _p_year(p_year); t _terms; grp text; prof _subject_profiles;
begin
  if _role() not in ('super_admin', 'admin', 'teacher') then raise exception 'NOT_ALLOWED: this page is for teachers and administrators'; end if;
  if not _a_can_view(p_class, p_subject, y) then raise exception 'NOT_ALLOWED: this class and subject are not yours'; end if;
  select * into t from _terms where id = p_term and year_id = y; if not found then raise exception 'NOT_FOUND: that term is not in this year'; end if;
  select report_group into grp from _class_years where class_id = p_class and year_id = y;
  select * into prof from _subject_profiles where year_id = y and report_group = grp and p_subject = any (source_subject_ids) order by sort_order limit 1;
  return jsonb_build_object(
    'year_id', y,
    'term', jsonb_build_object('id', t.id, 'name', t.name, 'midterm_date', t.midterm_date, 'start_date', t.start_date, 'end_date', t.end_date, 'locked', t.is_locked, 'reason', _lock_reason(y, t.id)),
    'can_enter', _a_can_enter(p_class, p_subject, y),
    'level', (select level from _classes where id = p_class),
    'profile', case when prof.id is null then null else jsonb_build_object('name', prof.display_name, 'test_max', prof.test_max, 'exam_max', prof.exam_max, 'midterm_max', prof.midterm_max) end,
    'assessments', coalesce((
      select jsonb_agg(jsonb_build_object('id', a.id, 'title', a.title, 'type_id', a.type_id, 'type_name', ty.name, 'kind', ty.kind, 'max', a.max_score, 'held_on', a.held_on,
               'is_locked', a.is_locked, 'lock_reason', coalesce(_lock_reason(a.year_id, a.term_id), case when a.is_locked then 'This assessment is locked.' end),
               'can_enter', _a_can_enter(a.class_id, a.subject_id, a.year_id),
               'entered', (select count(*) from _marks m where m.assessment_id = a.id), 'total', (select count(*) from _a_learners(a.id)))
             order by a.held_on nulls last, a.id)
        from _assessments a join _assessment_types ty on ty.id = a.type_id
       where a.year_id = y and a.term_id = p_term and a.class_id = p_class and a.subject_id = p_subject), '[]'::jsonb),
    'scale', coalesce((select jsonb_agg(jsonb_build_object('grade', g.grade, 'min', g.min_pct, 'max', g.max_pct) order by g.min_pct desc) from _dash_scale(y) g), '[]'::jsonb));
end $$;

-- ───────── C. the learners of a class (for an assessment that does not exist yet) ─────────
create or replace function _marks_roster(p_year bigint, p_class bigint) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare y bigint := _p_year(p_year);
begin
  if _role() not in ('super_admin', 'admin', 'teacher') then raise exception 'NOT_ALLOWED: this page is for teachers and administrators'; end if;
  if not exists (select 1 from _class_years where class_id = p_class and year_id = y) then raise exception 'NOT_FOUND: that class does not run this year'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('student_id', s.id, 'code', s.student_code, 'name', s.first_name || ' ' || s.last_name, 'gender', s.gender,
                                        'student_status', s.status, 'mark_status', null, 'score', null, 'in_class', true)
                     order by s.first_name, s.last_name, s.id)
      from _students s
     where s.deleted_at is null and s.status = 'Active'
       and exists (select 1 from _enrollments e where e.student_id = s.id and e.class_id = p_class and e.year_id = y and e.status <> 'left')), '[]'::jsonb);
end $$;

-- ───────── D. create (when new) and save in one step ─────────
-- p      : { term_id, class_id, subject_id, type_id, title, max_score, held_on }   p_rows: [{ student_id, status, score }]
-- When p_assessment is null a new assessment is made; otherwise title, maximum and date are updated only if they changed.
create or replace function _marks_submit(p_assessment bigint, p jsonb, p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v_id bigint := p_assessment; a _assessments; r jsonb; v_created boolean := false; v_year bigint; dup bigint; why text;
begin
  if _role() not in ('super_admin', 'teacher') then raise exception 'NOT_ALLOWED: only the subject teacher enters marks'; end if;
  if v_id is null then
    select year_id into v_year from _terms where id = nullif(p ->> 'term_id', '')::bigint;
    select id into dup from _assessments
     where year_id = v_year and term_id = (p ->> 'term_id')::bigint and class_id = (p ->> 'class_id')::bigint and subject_id = (p ->> 'subject_id')::bigint
       and lower(title) = lower(btrim(coalesce(p ->> 'title', '')));
    if dup is not null then raise exception 'INVALID: this class already has "%" for this subject and term. Choose it from the list instead.', btrim(p ->> 'title'); end if;
    r := _assess_save(null, p); v_id := (r ->> 'id')::bigint; v_created := true;
  else
    select * into a from _assessments where id = v_id; if not found then raise exception 'NOT_FOUND: that assessment does not exist'; end if;
    why := coalesce(_lock_reason(a.year_id, a.term_id), case when a.is_locked then 'This assessment is locked.' end);
    if why is not null then raise exception 'LOCKED: %', why; end if;
    if p is not null and (btrim(coalesce(p ->> 'title', a.title)) is distinct from a.title or nullif(p ->> 'max_score', '')::numeric is distinct from a.max_score
                          or nullif(p ->> 'held_on', '')::date is distinct from a.held_on) then
      r := _assess_save(v_id, p || jsonb_build_object('notes', a.notes));      -- keep the notes the assessment already has
    end if;
  end if;
  r := _marks_save(v_id, coalesce(p_rows, '[]'::jsonb));
  return r || jsonb_build_object('id', v_id, 'created', v_created);
end $$;

grant execute on function _marks_prepare(bigint, bigint, bigint, bigint), _marks_roster(bigint, bigint), _marks_submit(bigint, jsonb, jsonb) to anon, authenticated;

commit;
notify pgrst, 'reload schema';
select 'ok: 049_marks_entry_names' as result;
