-- 048  Dashboards for teachers, accountants and the finance office.
--      1. Search now works for a teacher too, but only inside her own classes: learners (name and code only), her classes, her subjects and her assessments.
--         Never parents, phone numbers, families, fees or receipts. Nobody can edit anything from the search.
--      2. A teacher's day from the new timetable (start and end of each lesson), used for the greeting and the "free period" message.
--      Run after 047. Safe to run twice. Nothing here changes any data.
begin;

create or replace function _search_all(p_q text, p_kinds text[] default null, p_limit int default 5) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare q text := trim(coalesce(p_q, '')); lk text; v_role text := _role(); y bigint := (select id from _years where is_active limit 1);
        lim int := greatest(1, least(coalesce(p_limit, 5), 10)); r jsonb := '[]'::jsonb; part jsonb; money boolean; mine bigint[] := '{}';
begin
  if _caller_id() is null or v_role not in ('super_admin', 'admin', 'accountant', 'teacher') then raise exception 'NOT_ALLOWED: search is not available for this account'; end if;
  if length(q) < 2 then return r; end if;
  lk := '%' || replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  money := true;
  if v_role = 'teacher' then mine := coalesce(_p_my_classes(y), '{}'); end if;   -- a teacher only ever sees the classes she teaches or looks after

  if p_kinds is null or 'learner' = any (p_kinds) then
    select coalesce(jsonb_agg(jsonb_build_object('kind', 'learner', 'title', upper(x.last_name) || ' ' || x.first_name, 'sub', x.student_code || coalesce(' · ' || x.cn, ''), 'badge', x.status, 'link', '#/students', 'q', x.student_code)), '[]'::jsonb) into part
      from (select s.last_name, s.first_name, s.student_code, s.status, (select _p_class_name(e.class_id, e.year_id) from _enrollments e where e.student_id = s.id and e.year_id = y order by e.id desc limit 1) cn
              from _students s where s.deleted_at is null and (v_role <> 'teacher' or exists (select 1 from _enrollments e where e.student_id = s.id and e.year_id = y and e.class_id = any (mine))) and (s.last_name || ' ' || s.first_name ilike lk or s.first_name || ' ' || s.last_name ilike lk or s.student_code ilike lk or (v_role <> 'teacher' and coalesce(s.sdms_code, '') ilike lk))
             order by (s.status = 'Active') desc, s.last_name, s.first_name limit lim) x;
    r := r || part;
  end if;

  if v_role <> 'teacher' and (p_kinds is null or 'guardian' = any (p_kinds)) then
    select coalesce(jsonb_agg(jsonb_build_object('kind', 'guardian', 'title', x.nm, 'sub', coalesce(x.phone, 'no phone') || coalesce(' · parent of ' || x.kids, ''), 'link', '#/students', 'q', coalesce(x.phone, x.nm))), '[]'::jsonb) into part
      from (select g.first_name || ' ' || g.last_name nm, g.phone,
                   (select string_agg(s.first_name, ', ' order by s.first_name) from _student_guardians sg join _students s on s.id = sg.student_id and s.deleted_at is null where sg.guardian_id = g.id) kids
              from _guardians g where g.is_active and (g.first_name || ' ' || g.last_name ilike lk or g.last_name || ' ' || g.first_name ilike lk or coalesce(g.phone, '') ilike lk or coalesce(g.phone2, '') ilike lk)
             order by g.last_name limit lim) x;
    r := r || part;
  end if;

  if v_role <> 'teacher' and (p_kinds is null or 'family' = any (p_kinds)) then
    select coalesce(jsonb_agg(jsonb_build_object('kind', 'family', 'title', x.name, 'sub', x.family_code || ' · ' || x.n || ' learner' || case when x.n = 1 then '' else 's' end, 'link', '#/families', 'q', x.name)), '[]'::jsonb) into part
      from (select f.name, f.family_code, (select count(*) from _students s where s.family_id = f.id and s.deleted_at is null) n from _families f where f.name ilike lk or f.family_code ilike lk order by f.name limit lim) x;
    r := r || part;
  end if;

  if v_role <> 'accountant' and (p_kinds is null or 'class' = any (p_kinds)) then
    select coalesce(jsonb_agg(jsonb_build_object('kind', 'class', 'title', x.nm, 'sub', x.n || ' learners' || coalesce(' · ' || x.tn, ''), 'link', '#/class-register')), '[]'::jsonb) into part
      from (select _p_class_name(cy.class_id, cy.year_id) nm, (select count(*) from _reg_roster(cy.year_id, cy.class_id) ro where ro.status = 'Active') n, (select name from _users where id = cy.teacher_id) tn
              from _class_years cy join _classes c on c.id = cy.class_id where cy.year_id = y and (v_role <> 'teacher' or cy.class_id = any (mine)) and (c.name ilike lk or coalesce(cy.display_name, '') ilike lk) order by c.sort_order limit lim) x;
    r := r || part;
  end if;

  if v_role not in ('accountant', 'teacher') and (p_kinds is null or 'teacher' = any (p_kinds)) then
    select coalesce(jsonb_agg(jsonb_build_object('kind', 'teacher', 'title', u.name, 'sub', coalesce(u.phone, u.username), 'link', '#/teachers')), '[]'::jsonb) into part
      from (select * from _users where role = 'teacher' and is_active and (name ilike lk or username ilike lk or coalesce(phone, '') ilike lk) order by name limit lim) u;
    r := r || part;
  end if;

  if v_role <> 'accountant' and (p_kinds is null or 'subject' = any (p_kinds)) then
    select coalesce(jsonb_agg(jsonb_build_object('kind', 'subject', 'title', s.name, 'sub', coalesce(s.level, 'All levels'), 'link', '#/classes-subjects')), '[]'::jsonb) into part
      from (select * from _subjects where is_active and (v_role <> 'teacher' or id in (select subject_id from _teaching where teacher_id = _caller_id() and year_id = y)) and (name ilike lk or coalesce(code, '') ilike lk) order by name limit lim) s;
    r := r || part;
  end if;

  if v_role <> 'accountant' and (p_kinds is null or 'assessment' = any (p_kinds)) then
    select coalesce(jsonb_agg(jsonb_build_object('kind', 'assessment', 'title', x.title, 'sub', x.sn || ' · ' || x.cn || ' · max ' || regexp_replace(x.max_score::text, '\.0+$', ''), 'badge', case when x.is_locked then 'Locked' else 'Open' end, 'link', '#/marks-database')), '[]'::jsonb) into part
      from (select a.title, a.max_score, a.is_locked, (select name from _subjects where id = a.subject_id) sn, _p_class_name(a.class_id, a.year_id) cn from _assessments a where a.year_id = y and (v_role <> 'teacher' or a.class_id = any (mine)) and a.title ilike lk order by a.held_on desc nulls last limit lim) x;
    r := r || part;
  end if;

  if v_role <> 'teacher' and (p_kinds is null or 'fee' = any (p_kinds)) then
    select coalesce(jsonb_agg(jsonb_build_object('kind', 'fee', 'title', f.name, 'sub', f.kind || ' · ' || f.frequency, 'badge', case when f.is_retired then 'Retired' else 'Active' end, 'link', '#/fee-structure')), '[]'::jsonb) into part
      from (select * from _fee_types where name ilike lk order by is_retired, sort_order limit lim) f;
    r := r || part;
  end if;

  if v_role <> 'teacher' and (p_kinds is null or 'receipt' = any (p_kinds) or 'payment' = any (p_kinds)) then
    select coalesce(jsonb_agg(jsonb_build_object('kind', 'receipt', 'title', x.receipt_no, 'sub', x.nm || ' · ' || regexp_replace(x.amount::text, '\.0+$', '') || ' RWF · ' || x.method || ' · ' || to_char(x.paid_on, 'DD Mon YYYY'), 'badge', x.status, 'link', '#/receipts', 'q', x.receipt_no)), '[]'::jsonb) into part
      from (select p.receipt_no, p.amount, p.method, p.paid_on, p.status, upper(s.last_name) || ' ' || s.first_name nm
              from _payments p join _students s on s.id = p.student_id
             where p.receipt_no ilike lk or coalesce(p.reference, '') ilike lk order by p.paid_on desc, p.id desc limit lim) x;
    r := r || part;
  end if;
  return r;
end $$;

create or replace function _dash_teacher_day() returns jsonb language plpgsql stable security definer set search_path = public, extensions as $$
declare me bigint := _caller_id(); y bigint := (select id from _years where is_active limit 1); today date := _att_today(); dow int := extract(isodow from _att_today());
begin
  if me is null or _role() not in ('teacher', 'admin', 'super_admin') then raise exception 'NOT_ALLOWED: this is the teacher''s day'; end if;
  return jsonb_build_object('weekday', trim(to_char(today, 'Day')), 'lessons', coalesce((
    select jsonb_agg(jsonb_build_object('start', split_part(t.slot, '-', 1), 'end', split_part(t.slot, '-', 2), 'class', _p_class_name(t.class_id, t.year_id), 'class_id', t.class_id,
             'subject', (select name from _subjects where id = t.subject_id), 'room', t.room,
             'attendance_taken', exists (select 1 from _attendance a where a.class_id = t.class_id and a.on_date = today)) order by t.slot)
      from _timetable t where t.year_id = y and t.teacher_id = me and t.day = dow), '[]'::jsonb));
end $$;


-- ── The teacher's and the school dashboards now read the v3 tables (_assessments, _marks, _enrollments, _teaching) ─────────────────────
-- They used to read the old school tables, so what teachers entered in Marks entry never showed up on the dashboards.
create or replace function _dash_teacher() returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  me bigint := _caller_id(); y bigint := _dash_year(); t _terms := _dash_term(_dash_year());
  today date := (now() at time zone 'Africa/Kigali')::date;
  classes_ids bigint[]; asm jsonb; notes jsonb; subj jsonb; grades jsonb; att jsonb; kp jsonb; mine jsonb; isfound boolean;
begin
  if me is null then raise exception 'NOT_ALLOWED'; end if;

  create temp table if not exists _dash_tmp_mine (class_id bigint, subject_id bigint) on commit drop; truncate _dash_tmp_mine;
  insert into _dash_tmp_mine select distinct tc.class_id, tc.subject_id from _teaching tc where tc.teacher_id = me and tc.year_id = y;
  select coalesce(array_agg(distinct x), '{}') into classes_ids from (select class_id x from _dash_tmp_mine union select class_id from _class_years where year_id = y and teacher_id = me) q;
  isfound := coalesce(array_length(classes_ids, 1), 0) > 0;

  select coalesce(jsonb_agg(jsonb_build_object('class_id', c.id, 'name', _dash_class_name(c.id, y),
      'learners', (select count(*) from _reg_roster(y, c.id) r where r.status = 'Active'),
      'class_teacher', exists (select 1 from _class_years cy where cy.class_id = c.id and cy.year_id = y and cy.teacher_id = me),
      'subjects', (select coalesce(jsonb_agg(sb.name order by sb.sort_order), '[]'::jsonb) from _dash_tmp_mine mm join _subjects sb on sb.id = mm.subject_id where mm.class_id = c.id)) order by c.sort_order), '[]'::jsonb)
    into mine from _classes c where c.id = any (classes_ids);

  create temp table if not exists _dash_tmp_ass (aid bigint, class_id bigint, subject_id bigint, atype text, akind text, aname text, mx numeric, locked boolean, d date, entered int, total int) on commit drop; truncate _dash_tmp_ass;
  insert into _dash_tmp_ass
    select a.id, a.class_id, a.subject_id, ty.name, ty.kind, a.title, a.max_score, coalesce(a.is_locked, false), a.held_on,
           (select count(*) from _a_learners(a.id) lr where exists (select 1 from _marks mk where mk.assessment_id = a.id and mk.student_id = lr.student_id and (mk.status in ('absent', 'excused') or mk.score is not null))),
           (select count(*) from _a_learners(a.id))
      from _assessments a join _assessment_types ty on ty.id = a.type_id join _dash_tmp_mine mm on mm.class_id = a.class_id and mm.subject_id = a.subject_id
     where t.id is not null and a.term_id = t.id;

  select coalesce(jsonb_agg(jsonb_build_object('id', aid, 'class', _dash_class_name(class_id, y), 'class_id', class_id, 'subject', (select name from _subjects where id = subject_id),
      'type', atype, 'name', aname, 'max', mx, 'locked', locked, 'date', d, 'entered', entered, 'total', total) order by class_id, d nulls last, aid), '[]'::jsonb) into asm from _dash_tmp_ass;

  select jsonb_build_object(
      'learners', (select count(distinct r.student_id) from unnest(classes_ids) cid cross join lateral _reg_roster(y, cid) r where r.status = 'Active'),
      'classes', coalesce(array_length(classes_ids, 1), 0),
      'assessments', (select count(*) from _dash_tmp_ass),
      'complete', (select count(*) from _dash_tmp_ass where total > 0 and entered >= total),
      'locked', (select count(*) from _dash_tmp_ass where locked),
      'entered', (select coalesce(sum(entered), 0) from _dash_tmp_ass),
      'slots', (select coalesce(sum(total), 0) from _dash_tmp_ass),
      'average', (select round(avg(m.score / a.mx * 100), 1) from _marks m join _dash_tmp_ass a on a.aid = m.assessment_id where m.score is not null and a.mx > 0 and a.akind <> 'welcoming'),
      'marks_today', (select count(*) from _marks m join _dash_tmp_ass a on a.aid = m.assessment_id where (m.entered_at at time zone 'Africa/Kigali')::date = today))
    into kp;

  select coalesce(jsonb_agg(jsonb_build_object('subject', nm, 'entered', e, 'total', tt) order by nm), '[]'::jsonb) into subj from (
    select (select name from _subjects where id = subject_id) nm, sum(entered) e, sum(total) tt from _dash_tmp_ass group by subject_id) q;

  create temp table if not exists _dash_tmp_g (avg_pct numeric) on commit drop; truncate _dash_tmp_g;
  insert into _dash_tmp_g select avg(m.score / a.mx * 100) from _marks m join _dash_tmp_ass a on a.aid = m.assessment_id join _students s on s.id = m.student_id
    where s.status = 'Active' and m.score is not null and a.akind <> 'welcoming' and a.mx > 0 group by m.student_id;
  select jsonb_build_object('learners', (select count(*) from _dash_tmp_g), 'bands', coalesce((select jsonb_agg(jsonb_build_object('grade', g.grade, 'min', g.min_pct, 'max', g.max_pct,
      'n', (select count(*) from _dash_tmp_g v where v.avg_pct >= g.min_pct and not exists (select 1 from _dash_scale(y) h where h.min_pct > g.min_pct and v.avg_pct >= h.min_pct))) order by g.min_pct desc) from _dash_scale(y) g), '[]'::jsonb))
    into grades;

  select coalesce(jsonb_agg(jsonb_build_object('class', _dash_class_name(cy.class_id, y), 'class_id', cy.class_id,
      'taken', exists (select 1 from _attendance ar where ar.class_id = cy.class_id and ar.on_date = today),
      'present', (select count(*) from _attendance ar where ar.class_id = cy.class_id and ar.on_date = today and ar.status in ('present', 'late')),
      'absent', (select count(*) from _attendance ar where ar.class_id = cy.class_id and ar.on_date = today and ar.status = 'absent'),
      'last_day', (select max(on_date) from _attendance ar where ar.class_id = cy.class_id and ar.on_date <= today))), '[]'::jsonb)
    into att from _class_years cy where cy.year_id = y and cy.teacher_id = me;

  select coalesce(jsonb_agg(n order by (n ->> 'at') desc), '[]'::jsonb) into notes from (
    select jsonb_build_object('kind', 'request', 'status', r.status, 'text', r.target_label, 'note', r.decision_note, 'at', coalesce(r.decided_at, r.created_at)) n
      from _edit_requests r where r.requested_by = me and r.status in ('approved', 'rejected') and r.decided_at > now() - interval '30 days'
     order by r.decided_at desc limit 4) q;

  return jsonb_build_object('generated', now(), 'year_id', y, 'term', case when t.id is null then null else jsonb_build_object('id', t.id, 'name', t.name, 'start', t.start_date, 'end', t.end_date,
      'days_total', greatest(t.end_date - t.start_date, 1), 'days_done', greatest(least(today - t.start_date, t.end_date - t.start_date), 0), 'days_left', greatest(t.end_date - today, 0)) end,
    'found', isfound, 'weekday', trim(to_char(today, 'Day')), 'kpi', kp, 'classes', mine, 'assessments', asm, 'subjects', subj, 'grades', grades,
    'today', '[]'::jsonb, 'attendance', att, 'notices', notes);
end $$;

create or replace function _dash_school(p_year bigint DEFAULT NULL::bigint) returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  y bigint := _dash_year(p_year);
  t _terms := _dash_term(_dash_year(p_year));
  today date := (now() at time zone 'Africa/Kigali')::date;
  yr jsonb; term jsonb; stu jsonb; cls jsonb; grades jsonb; att jsonb; fin jsonb; mk jsonb; top jsonb; risk jsonb; feed jsonb; qual jsonb; ass jsonb;
  last_att date;
begin
  if not _is_admin() then raise exception 'NOT_ALLOWED: this dashboard is for administrators'; end if;

  select jsonb_build_object('id', id, 'name', name, 'locked', is_locked) into yr from _years where id = y;
  if t.id is not null then
    term := jsonb_build_object('id', t.id, 'name', t.name, 'start', t.start_date, 'end', t.end_date, 'status', t.status,
      'days_total', greatest((t.end_date - t.start_date), 1), 'days_done', greatest(least(today - t.start_date, t.end_date - t.start_date), 0),
      'days_left', greatest(t.end_date - today, 0));
  end if;

  -- learners
  select jsonb_build_object(
      'active',      count(*) filter (where s.status = 'Active'),
      'transferred', count(*) filter (where s.status = 'Transferred'),
      'inactive',    count(*) filter (where s.status = 'Inactive'),
      'girls',       count(*) filter (where s.status = 'Active' and lower(coalesce(s.gender, '')) in ('f', 'female')),
      'boys',        count(*) filter (where s.status = 'Active' and lower(coalesce(s.gender, '')) in ('m', 'male')),
      'joined_term', count(*) filter (where s.status = 'Active' and t.id is not null and s.enrollment_date between t.start_date and t.end_date))
    into stu from _students s where s.deleted_at is null;

  -- per-learner average over this term's assessments (every type except Welcoming Test, which has its own report)
  create temp table if not exists _dash_tmp_avg (student_id bigint, class_id bigint, avg_pct numeric, n int) on commit drop;
  truncate _dash_tmp_avg;
  insert into _dash_tmp_avg
    select s.id, e.class_id, avg(m.score / a.max_score * 100), count(*)
      from _students s join _enrollments e on e.student_id = s.id and e.year_id = y join _marks m on m.student_id = s.id join _assessments a on a.id = m.assessment_id and a.class_id = e.class_id
      join _assessment_types ty on ty.id = a.type_id
     where s.status = 'Active' and s.deleted_at is null and t.id is not null and a.term_id = t.id and m.score is not null
       and ty.kind <> 'welcoming' and a.max_score > 0
     group by s.id, e.class_id;

  -- one row per class: learners, average, marks entered against marks expected
  select coalesce(jsonb_agg(obj order by so, nm), '[]'::jsonb) into cls from (
    select c.sort_order so, _dash_class_name(c.id, y) nm,
      jsonb_build_object('class_id', c.id, 'name', _dash_class_name(c.id, y),
        'learners', (select count(*) from _reg_roster(y, c.id) r where r.status = 'Active'),
        'avg', (select round(avg(avg_pct), 1) from _dash_tmp_avg v where v.class_id = c.id),
        'marked', (select count(*) from _dash_tmp_avg v where v.class_id = c.id),
        'entered', (select count(*) from _assessments a cross join lateral _a_learners(a.id) lr where a.class_id = c.id and a.term_id = t.id and exists (select 1 from _marks mk where mk.assessment_id = a.id and mk.student_id = lr.student_id and (mk.status in ('absent', 'excused') or mk.score is not null))),
        'slots', (select count(*) from _assessments a cross join lateral _a_learners(a.id) lr where a.class_id = c.id and a.term_id = t.id),
        'fee_expected', (select coalesce(sum(f.amount - f.waived_amount), 0) from _fees f join _enrollments e on e.student_id = f.student_id and e.year_id = f.year_id
                          where e.class_id = c.id and f.year_id = y and f.status = 'active'),
        'fee_paid', (select coalesce(sum(p.amount), 0) from _payments p join _enrollments e on e.student_id = p.student_id and e.year_id = p.year_id
                      where e.class_id = c.id and p.year_id = y and p.status = 'valid')) obj
      from _classes c where exists (select 1 from _class_years cy where cy.class_id = c.id and cy.year_id = y)) q;

  -- grades
  select jsonb_build_object(
      'learners', (select count(*) from _dash_tmp_avg),
      'average',  (select round(avg(avg_pct), 1) from _dash_tmp_avg),
      'pass_rate', (select case when count(*) = 0 then null else round(100.0 * count(*) filter (where avg_pct >= 50) / count(*), 1) end from _dash_tmp_avg),
      'bands', coalesce((select jsonb_agg(jsonb_build_object('grade', g.grade, 'min', g.min_pct, 'max', g.max_pct,
                 'n', (select count(*) from _dash_tmp_avg v where v.avg_pct >= g.min_pct and not exists (select 1 from _dash_scale(y) h where h.min_pct > g.min_pct and v.avg_pct >= h.min_pct))) order by g.min_pct desc)
                 from _dash_scale(y) g), '[]'::jsonb))
    into grades;

  -- marks and assessments
  select jsonb_build_object(
      'assessments', (select count(*) from _assessments a where a.term_id = t.id),
      'locked',      (select count(*) from _assessments a where a.term_id = t.id and a.is_locked),
      'this_week',   (select count(*) from _assessments a where a.term_id = t.id and coalesce(a.held_on, a.created_at::date) >= today - 7),
      'marks',       (select count(*) from _marks m join _assessments a on a.id = m.assessment_id where a.term_id = t.id and (m.score is not null or m.status in ('absent', 'excused'))),
      'marks_today', (select count(*) from _marks m join _assessments a on a.id = m.assessment_id where a.term_id = t.id and (m.entered_at at time zone 'Africa/Kigali')::date = today),
      'by_type',     coalesce((select jsonb_agg(jsonb_build_object('type', ty, 'n', n) order by n desc) from (
                       select coalesce(x.name, 'Other') ty, count(*) n from _assessments a left join _assessment_types x on x.id = a.type_id where a.term_id = t.id group by 1) z), '[]'::jsonb))
    into ass;

  -- attendance: the newest day that has records, and the last 14 school days
  select max(ar.on_date) into last_att from _attendance ar where ar.on_date <= today;
  select jsonb_build_object(
      'day', last_att,
      'present', (select count(*) from _attendance ar join _students s on s.id = ar.student_id where ar.on_date = last_att and ar.status in ('present', 'late') and s.status = 'Active'),
      'absent',  (select count(*) from _attendance ar join _students s on s.id = ar.student_id where ar.on_date = last_att and ar.status = 'absent' and s.status = 'Active'),
      'series',  coalesce((select jsonb_agg(jsonb_build_object('d', d, 'present', p, 'absent', a, 'rate', case when p + a = 0 then null else round(100.0 * p / (p + a), 1) end) order by d)
                    from (select * from (
                      select ar.on_date d, count(*) filter (where ar.status in ('present', 'late')) p, count(*) filter (where ar.status = 'absent') a
                        from _attendance ar join _students s on s.id = ar.student_id and s.status = 'Active'
                       where ar.on_date <= today group by 1 order by 1 desc limit 14) w) w2), '[]'::jsonb),
      'weekday', coalesce((select jsonb_agg(jsonb_build_object('dow', dow, 'rate', r) order by dow) from (
                    select extract(isodow from ar.on_date)::int dow,
                           round(100.0 * count(*) filter (where ar.status in ('present', 'late')) / nullif(count(*), 0), 1) r
                      from _attendance ar join _students s on s.id = ar.student_id and s.status = 'Active'
                     where t.id is not null and ar.on_date between t.start_date and least(t.end_date, today) group by 1) z), '[]'::jsonb),
      'by_class', coalesce((select jsonb_agg(jsonb_build_object('class_id', cid, 'name', _dash_class_name(cid, y), 'rate', r) order by so) from (
                    select ar.class_id cid, (select sort_order from _classes where id = ar.class_id) so,
                           round(100.0 * count(*) filter (where ar.status in ('present', 'late')) / nullif(count(*), 0), 1) r
                      from _attendance ar join _students s on s.id = ar.student_id and s.status = 'Active'
                     where t.id is not null and ar.on_date between t.start_date and least(t.end_date, today) group by ar.class_id) z), '[]'::jsonb))
    into att;

  -- money, whole school (the same figures as the Balances page)
  select jsonb_build_object(
      'expected',  (select coalesce(sum(f.amount - f.waived_amount), 0) from _fees f where f.year_id = y and f.status = 'active'),
      'collected', (select coalesce(sum(p.amount), 0) from _payments p where p.year_id = y and p.status = 'valid'),
      'waived',    (select coalesce(sum(f.waived_amount), 0) from _fees f where f.year_id = y and f.status = 'active'),
      'today',     (select coalesce(sum(p.amount), 0) from _payments p where p.kind = 'receipt' and p.status = 'valid' and p.paid_on = today),
      'today_n',   (select count(*) from _payments p where p.kind = 'receipt' and p.status = 'valid' and p.paid_on = today))
    into fin;

  -- best and weakest learners (at least 3 marks so one lucky quiz does not decide it)
  select coalesce(jsonb_agg(jsonb_build_object('name', nm, 'class', cn, 'avg', av) order by av desc), '[]'::jsonb) into top from (
    select s.first_name || ' ' || s.last_name nm, _dash_class_name(v.class_id, y) cn, round(v.avg_pct, 1) av
      from _dash_tmp_avg v join _students s on s.id = v.student_id where v.n >= 3 order by v.avg_pct desc limit 5) q;
  select coalesce(jsonb_agg(jsonb_build_object('name', nm, 'class', cn, 'avg', av, 'phone', ph) order by av), '[]'::jsonb) into risk from (
    select s.first_name || ' ' || s.last_name nm, _dash_class_name(v.class_id, y) cn, round(v.avg_pct, 1) av,
           (select gg.phone from _student_guardians sg join _guardians gg on gg.id = sg.guardian_id where sg.student_id = s.id order by sg.is_primary desc, sg.guardian_id limit 1) ph
      from _dash_tmp_avg v join _students s on s.id = v.student_id where v.n >= 3 and v.avg_pct < 50 order by v.avg_pct limit 8) q;

  -- what people did lately
  select coalesce(jsonb_agg(jsonb_build_object('at', a.at, 'who', coalesce(u.name, 'System'), 'role', a.role, 'action', a.action, 'entity', a.entity, 'detail', a.detail) order by a.at desc), '[]'::jsonb)
    into feed from (select * from _audit_log order by at desc limit 8) a left join _users u on u.id = a.user_id;

  -- records that are incomplete (things an administrator would want to fix)
  select jsonb_build_object(
      'no_birth_date', count(*) filter (where s.date_of_birth is null),
      'no_guardian_phone', count(*) filter (where not exists (select 1 from _student_guardians sg join _guardians gg on gg.id = sg.guardian_id where sg.student_id = s.id and coalesce(btrim(gg.phone), '') <> '')),
      'no_class', count(*) filter (where not exists (select 1 from _enrollments e where e.student_id = s.id and e.year_id = y)),
      'active', count(*)) into qual
    from _students s where s.status = 'Active' and s.deleted_at is null;

  return jsonb_build_object('generated', now(), 'year', yr, 'term', term, 'students', stu, 'classes', cls, 'grades', grades, 'assessments', ass,
    'attendance', att, 'finance', fin, 'top', top, 'risk', risk, 'feed', feed, 'quality', qual,
    'staff', (select count(distinct r.user_id) from _user_roles r join _users u on u.id = r.user_id where u.is_active and r.role = 'teacher'));
end $$;

-- finance dashboard: the academic years a person can switch to
create or replace function _dash_finance_years() returns jsonb language sql stable security definer set search_path = public, extensions as $$
  select case when _role() in ('accountant', 'admin', 'super_admin') then coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'active', is_active) order by id desc) from _years), '[]'::jsonb) else null end
$$;

grant execute on function _search_all(text, text[], int), _dash_teacher_day(), _dash_teacher(), _dash_school(bigint), _dash_finance_years() to anon, authenticated;
commit;
notify pgrst, 'reload schema';
select 'ok: 048_dashboards_roles' as result;
