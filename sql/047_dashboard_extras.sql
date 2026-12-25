-- 047  Dashboard extras: search across the whole school, learner birthdays, and the numbers behind the administrator's own dashboard.
--      Run after 045. Safe to run twice. Nothing here changes any data.
begin;

-- search: learners, parents and phones, families, classes, teachers, subjects, assessments, fees, payments and receipts
create or replace function _search_all(p_q text, p_kinds text[] default null, p_limit int default 5) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare q text := trim(coalesce(p_q, '')); lk text; v_role text := _role(); y bigint := (select id from _years where is_active limit 1);
        lim int := greatest(1, least(coalesce(p_limit, 5), 10)); r jsonb := '[]'::jsonb; part jsonb; money boolean;
begin
  if _caller_id() is null or v_role not in ('super_admin', 'admin', 'accountant') then raise exception 'NOT_ALLOWED: search is for administrators and the finance office'; end if;
  if length(q) < 2 then return r; end if;
  lk := '%' || replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  money := true;

  if p_kinds is null or 'learner' = any (p_kinds) then
    select coalesce(jsonb_agg(jsonb_build_object('kind', 'learner', 'title', upper(x.last_name) || ' ' || x.first_name, 'sub', x.student_code || coalesce(' · ' || x.cn, ''), 'badge', x.status, 'link', '#/students', 'q', x.student_code)), '[]'::jsonb) into part
      from (select s.last_name, s.first_name, s.student_code, s.status, (select _p_class_name(e.class_id, e.year_id) from _enrollments e where e.student_id = s.id and e.year_id = y order by e.id desc limit 1) cn
              from _students s where s.deleted_at is null and (s.last_name || ' ' || s.first_name ilike lk or s.first_name || ' ' || s.last_name ilike lk or s.student_code ilike lk or coalesce(s.sdms_code, '') ilike lk)
             order by (s.status = 'Active') desc, s.last_name, s.first_name limit lim) x;
    r := r || part;
  end if;

  if p_kinds is null or 'guardian' = any (p_kinds) then
    select coalesce(jsonb_agg(jsonb_build_object('kind', 'guardian', 'title', x.nm, 'sub', coalesce(x.phone, 'no phone') || coalesce(' · parent of ' || x.kids, ''), 'link', '#/students', 'q', coalesce(x.phone, x.nm))), '[]'::jsonb) into part
      from (select g.first_name || ' ' || g.last_name nm, g.phone,
                   (select string_agg(s.first_name, ', ' order by s.first_name) from _student_guardians sg join _students s on s.id = sg.student_id and s.deleted_at is null where sg.guardian_id = g.id) kids
              from _guardians g where g.is_active and (g.first_name || ' ' || g.last_name ilike lk or g.last_name || ' ' || g.first_name ilike lk or coalesce(g.phone, '') ilike lk or coalesce(g.phone2, '') ilike lk)
             order by g.last_name limit lim) x;
    r := r || part;
  end if;

  if p_kinds is null or 'family' = any (p_kinds) then
    select coalesce(jsonb_agg(jsonb_build_object('kind', 'family', 'title', x.name, 'sub', x.family_code || ' · ' || x.n || ' learner' || case when x.n = 1 then '' else 's' end, 'link', '#/families', 'q', x.name)), '[]'::jsonb) into part
      from (select f.name, f.family_code, (select count(*) from _students s where s.family_id = f.id and s.deleted_at is null) n from _families f where f.name ilike lk or f.family_code ilike lk order by f.name limit lim) x;
    r := r || part;
  end if;

  if v_role <> 'accountant' and (p_kinds is null or 'class' = any (p_kinds)) then
    select coalesce(jsonb_agg(jsonb_build_object('kind', 'class', 'title', x.nm, 'sub', x.n || ' learners' || coalesce(' · ' || x.tn, ''), 'link', '#/class-register')), '[]'::jsonb) into part
      from (select _p_class_name(cy.class_id, cy.year_id) nm, (select count(*) from _reg_roster(cy.year_id, cy.class_id) ro where ro.status = 'Active') n, (select name from _users where id = cy.teacher_id) tn
              from _class_years cy join _classes c on c.id = cy.class_id where cy.year_id = y and (c.name ilike lk or coalesce(cy.display_name, '') ilike lk) order by c.sort_order limit lim) x;
    r := r || part;
  end if;

  if v_role <> 'accountant' and (p_kinds is null or 'teacher' = any (p_kinds)) then
    select coalesce(jsonb_agg(jsonb_build_object('kind', 'teacher', 'title', u.name, 'sub', coalesce(u.phone, u.username), 'link', '#/teachers')), '[]'::jsonb) into part
      from (select * from _users where role = 'teacher' and is_active and (name ilike lk or username ilike lk or coalesce(phone, '') ilike lk) order by name limit lim) u;
    r := r || part;
  end if;

  if v_role <> 'accountant' and (p_kinds is null or 'subject' = any (p_kinds)) then
    select coalesce(jsonb_agg(jsonb_build_object('kind', 'subject', 'title', s.name, 'sub', coalesce(s.level, 'All levels'), 'link', '#/classes-subjects')), '[]'::jsonb) into part
      from (select * from _subjects where is_active and (name ilike lk or coalesce(code, '') ilike lk) order by name limit lim) s;
    r := r || part;
  end if;

  if v_role <> 'accountant' and (p_kinds is null or 'assessment' = any (p_kinds)) then
    select coalesce(jsonb_agg(jsonb_build_object('kind', 'assessment', 'title', x.title, 'sub', x.sn || ' · ' || x.cn || ' · max ' || regexp_replace(x.max_score::text, '\.0+$', ''), 'badge', case when x.is_locked then 'Locked' else 'Open' end, 'link', '#/marks-database')), '[]'::jsonb) into part
      from (select a.title, a.max_score, a.is_locked, (select name from _subjects where id = a.subject_id) sn, _p_class_name(a.class_id, a.year_id) cn from _assessments a where a.year_id = y and a.title ilike lk order by a.held_on desc nulls last limit lim) x;
    r := r || part;
  end if;

  if p_kinds is null or 'fee' = any (p_kinds) then
    select coalesce(jsonb_agg(jsonb_build_object('kind', 'fee', 'title', f.name, 'sub', f.kind || ' · ' || f.frequency, 'badge', case when f.is_retired then 'Retired' else 'Active' end, 'link', '#/fee-structure')), '[]'::jsonb) into part
      from (select * from _fee_types where name ilike lk order by is_retired, sort_order limit lim) f;
    r := r || part;
  end if;

  if p_kinds is null or 'receipt' = any (p_kinds) or 'payment' = any (p_kinds) then
    select coalesce(jsonb_agg(jsonb_build_object('kind', 'receipt', 'title', x.receipt_no, 'sub', x.nm || ' · ' || regexp_replace(x.amount::text, '\.0+$', '') || ' RWF · ' || x.method || ' · ' || to_char(x.paid_on, 'DD Mon YYYY'), 'badge', x.status, 'link', '#/receipts', 'q', x.receipt_no)), '[]'::jsonb) into part
      from (select p.receipt_no, p.amount, p.method, p.paid_on, p.status, upper(s.last_name) || ' ' || s.first_name nm
              from _payments p join _students s on s.id = p.student_id
             where p.receipt_no ilike lk or coalesce(p.reference, '') ilike lk order by p.paid_on desc, p.id desc limit lim) x;
    r := r || part;
  end if;
  return r;
end $$;

-- birthdays of active learners: today and the next p_days days
create or replace function _dash_birthdays(p_days int default 14) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare y bigint := (select id from _years where is_active limit 1); d int := greatest(1, least(coalesce(p_days, 14), 60)); t date := _att_today();
begin
  if _role() not in ('super_admin', 'admin') then raise exception 'NOT_ALLOWED: this is for administrators'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'name', b.nm, 'class', b.cn, 'on', b.nxt, 'days', b.nxt - t, 'age', b.age, 'girl', b.gender ilike 'f%') order by b.nxt, b.nm)
    from (select s.id, upper(s.last_name) || ' ' || s.first_name nm, s.gender, x.nxt, extract(year from x.nxt)::int - extract(year from s.date_of_birth)::int age,
                 (select _p_class_name(e.class_id, e.year_id) from _enrollments e where e.student_id = s.id and e.year_id = y order by e.id desc limit 1) cn
            from _students s
            cross join lateral (select case when (s.date_of_birth + ((extract(year from t) - extract(year from s.date_of_birth))::int * interval '1 year'))::date >= t
                                            then (s.date_of_birth + ((extract(year from t) - extract(year from s.date_of_birth))::int * interval '1 year'))::date
                                            else (s.date_of_birth + (((extract(year from t) - extract(year from s.date_of_birth))::int + 1) * interval '1 year'))::date end nxt) x
           where s.deleted_at is null and s.status = 'Active' and s.date_of_birth is not null and s.date_of_birth < t
             and exists (select 1 from _enrollments e where e.student_id = s.id and e.year_id = y)
             and x.nxt - t <= d) b), '[]'::jsonb);
end $$;

-- the administrator's own picture: who took today's register, how far marking has got, what is confirmed
create or replace function _dash_admin() returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare y bigint := (select id from _years where is_active limit 1); t _terms; today date := _att_today();
begin
  if _role() not in ('super_admin', 'admin') then raise exception 'NOT_ALLOWED: this is for administrators'; end if;
  select * into t from _terms where year_id = y and status = 'active' order by start_date limit 1;
  if t.id is null then select * into t from _terms where year_id = y and start_date <= today order by start_date desc limit 1; end if;
  return jsonb_build_object('today', today, 'term', t.id,
    'classes', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', _p_class_name(c.id, y), 'learners', ro.n, 'teacher', (select name from _users where id = cy.teacher_id),
          'att_taken', exists (select 1 from _attendance a where a.class_id = c.id and a.on_date = today), 'att_present', (select count(*) from _attendance a where a.class_id = c.id and a.on_date = today and a.status in ('present', 'late')),
          'att_absent', (select count(*) from _attendance a where a.class_id = c.id and a.on_date = today and a.status = 'absent'),
          'assessments', m.n, 'locked', m.locked, 'expected', m.expected, 'entered', m.entered,
          'endterm_confirmed', exists (select 1 from _report_locks l where l.year_id = y and l.term_id = t.id and l.kind = 'endterm' and l.class_id = c.id and l.reopened_at is null),
          'midterm_confirmed', exists (select 1 from _report_locks l where l.year_id = y and l.term_id = t.id and l.kind = 'midterm' and l.class_id = c.id and l.reopened_at is null)) order by c.sort_order, c.id)
        from _class_years cy join _classes c on c.id = cy.class_id
        cross join lateral (select count(*) n from _reg_roster(y, c.id) r where r.status = 'Active') ro
        cross join lateral (select count(a.id) n, count(a.id) filter (where a.is_locked) locked, coalesce(sum(z.l), 0) expected, coalesce(sum(z.e), 0) entered
                              from _assessments a cross join lateral (select count(*) l, count(*) filter (where exists (select 1 from _marks mk where mk.assessment_id = a.id and mk.student_id = lr.student_id and (mk.status in ('absent', 'excused') or mk.score is not null))) e from _a_learners(a.id) lr) z
                             where a.class_id = c.id and a.year_id = y and a.term_id = t.id) m
        where cy.year_id = y), '[]'::jsonb),
    'new_learners', (select count(*) from _enrollments e join _students s on s.id = e.student_id where e.year_id = y and e.created_at > now() - interval '14 days' and s.created_at > now() - interval '14 days'),
    'first_day', t.start_date = today, 'term_name', t.name);
end $$;

grant execute on function _search_all(text, text[], int), _dash_birthdays(int), _dash_admin() to anon, authenticated;
commit;
notify pgrst, 'reload schema';
select 'ok: 047_dashboard_extras' as result;
