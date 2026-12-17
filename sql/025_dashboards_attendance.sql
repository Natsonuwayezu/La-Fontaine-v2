-- 025_dashboards_attendance.sql
-- Stage 8: the dashboards now read the new attendance table (_attendance) instead of the old attendance_records.
-- Run AFTER 023_attendance.sql and 024_attendance_migrate.sql (otherwise the attendance panels are empty). Safe to run twice.
-- Only the attendance parts changed. A learner who is present or late counts as attending.
begin;

create or replace function _dash_school(p_year bigint default null) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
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
    into stu from students s where not coalesce(s.is_deleted, false);

  -- per-learner average over this term's assessments (every type except Welcoming Test, which has its own report)
  create temp table if not exists _dash_tmp_avg (student_id bigint, class_id bigint, avg_pct numeric, n int) on commit drop;
  truncate _dash_tmp_avg;
  insert into _dash_tmp_avg
    select s.id, s.class_id, avg(m.score / a.max_marks * 100), count(*)
      from students s join marks m on m.student_id = s.id join assessments a on a.id = m.assessment_id
     where s.status = 'Active' and not coalesce(s.is_deleted, false) and a.term_id = t.id
       and a.assessment_type is distinct from 'Welcoming Test' and a.max_marks > 0
     group by s.id, s.class_id;

  -- one row per class: learners, average, marks entered against marks expected
  select coalesce(jsonb_agg(obj order by so, nm), '[]'::jsonb) into cls from (
    select c.sort_order so, _dash_class_name(c.id, y) nm,
      jsonb_build_object('class_id', c.id, 'name', _dash_class_name(c.id, y),
        'learners', (select count(*) from students s where s.class_id = c.id and s.status = 'Active' and not coalesce(s.is_deleted, false)),
        'avg', (select round(avg(avg_pct), 1) from _dash_tmp_avg v where v.class_id = c.id),
        'marked', (select count(*) from _dash_tmp_avg v where v.class_id = c.id),
        'entered', (select count(*) from marks m join assessments a on a.id = m.assessment_id join students s on s.id = m.student_id
                     where a.class_id = c.id and a.term_id = t.id and s.status = 'Active' and s.class_id = c.id),
        'slots', (select count(*) from assessments a where a.class_id = c.id and a.term_id = t.id)
                 * (select count(*) from students s where s.class_id = c.id and s.status = 'Active' and not coalesce(s.is_deleted, false)),
        'fee_expected', (select coalesce(sum(f.amount), 0) from student_fees f join students s on s.id = f.student_id
                          where s.class_id = c.id and f.academic_year_id = y and not coalesce(f.is_archived, false) and not coalesce(f.manually_deleted, false) and not coalesce(f.is_waived, false)),
        'fee_paid', (select coalesce(sum(f.paid_amount), 0) from student_fees f join students s on s.id = f.student_id
                      where s.class_id = c.id and f.academic_year_id = y and not coalesce(f.is_archived, false) and not coalesce(f.manually_deleted, false) and not coalesce(f.is_waived, false))) obj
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
      'assessments', (select count(*) from assessments a where a.term_id = t.id),
      'locked',      (select count(*) from assessments a where a.term_id = t.id and a.is_locked),
      'this_week',   (select count(*) from assessments a where a.term_id = t.id and coalesce(a.date, a.recorded_at) >= today - 7),
      'marks',       (select count(*) from marks m join assessments a on a.id = m.assessment_id where a.term_id = t.id),
      'marks_today', (select count(*) from marks m join assessments a on a.id = m.assessment_id where a.term_id = t.id and (m.entered_at at time zone 'Africa/Kigali')::date = today),
      'by_type',     coalesce((select jsonb_agg(jsonb_build_object('type', ty, 'n', n) order by n desc) from (
                       select coalesce(a.assessment_type, 'Other') ty, count(*) n from assessments a where a.term_id = t.id group by 1) z), '[]'::jsonb))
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

  -- money, whole school
  select jsonb_build_object(
      'expected',  coalesce(sum(f.amount) filter (where not coalesce(f.is_waived, false)), 0),
      'collected', coalesce(sum(f.paid_amount) filter (where not coalesce(f.is_waived, false)), 0),
      'waived',    coalesce(sum(f.amount) filter (where coalesce(f.is_waived, false)), 0),
      'today',     (select coalesce(sum(p.amount), 0) from payments p where p.payment_date = today and not exists (select 1 from payment_reversals r where r.original_payment_id = p.id)),
      'today_n',   (select count(*) from payments p where p.payment_date = today and not exists (select 1 from payment_reversals r where r.original_payment_id = p.id)))
    into fin
    from student_fees f join students s on s.id = f.student_id
   where f.academic_year_id = y and not coalesce(f.is_archived, false) and not coalesce(f.manually_deleted, false) and not coalesce(s.is_deleted, false);

  -- best and weakest learners (at least 3 marks so one lucky quiz does not decide it)
  select coalesce(jsonb_agg(jsonb_build_object('name', nm, 'class', cn, 'avg', av) order by av desc), '[]'::jsonb) into top from (
    select s.first_name || ' ' || s.last_name nm, _dash_class_name(v.class_id, y) cn, round(v.avg_pct, 1) av
      from _dash_tmp_avg v join students s on s.id = v.student_id where v.n >= 3 order by v.avg_pct desc limit 5) q;
  select coalesce(jsonb_agg(jsonb_build_object('name', nm, 'class', cn, 'avg', av, 'phone', ph) order by av), '[]'::jsonb) into risk from (
    select s.first_name || ' ' || s.last_name nm, _dash_class_name(v.class_id, y) cn, round(v.avg_pct, 1) av, s.guardian_phone ph
      from _dash_tmp_avg v join students s on s.id = v.student_id where v.n >= 3 and v.avg_pct < 50 order by v.avg_pct limit 8) q;

  -- what people did lately
  select coalesce(jsonb_agg(jsonb_build_object('at', a.at, 'who', coalesce(u.name, 'System'), 'role', a.role, 'action', a.action, 'entity', a.entity, 'detail', a.detail) order by a.at desc), '[]'::jsonb)
    into feed from (select * from _audit_log order by at desc limit 8) a left join _users u on u.id = a.user_id;

  -- records that are incomplete (things an administrator would want to fix)
  select jsonb_build_object(
      'no_birth_date', count(*) filter (where s.date_of_birth is null),
      'no_guardian_phone', count(*) filter (where coalesce(btrim(s.guardian_phone), '') = ''),
      'no_class', count(*) filter (where s.class_id is null),
      'active', count(*)) into qual
    from students s where s.status = 'Active' and not coalesce(s.is_deleted, false);

  return jsonb_build_object('generated', now(), 'year', yr, 'term', term, 'students', stu, 'classes', cls, 'grades', grades, 'assessments', ass,
    'attendance', att, 'finance', fin, 'top', top, 'risk', risk, 'feed', feed, 'quality', qual,
    'staff', (select count(distinct r.user_id) from _user_roles r join _users u on u.id = r.user_id where u.is_active and r.role = 'teacher'));
end $$;

create or replace function _dash_teacher() returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  me bigint := _caller_id();
  y bigint := _dash_year();
  t _terms := _dash_term(_dash_year());
  today date := (now() at time zone 'Africa/Kigali')::date;
  tid bigint;      -- this person's id in the older teachers table (assignments and the timetable still use it)
  uname text; classes_ids bigint[]; res jsonb; asm jsonb; todayc jsonb; notes jsonb; subj jsonb; grades jsonb; att jsonb; kp jsonb; mine jsonb;
begin
  if me is null then raise exception 'NOT_ALLOWED'; end if;
  select username into uname from _users where id = me;
  select id into tid from teachers where lower(username) = lower(uname) limit 1;

  create temp table if not exists _dash_tmp_mine (class_id bigint, subject_id bigint) on commit drop;
  truncate _dash_tmp_mine;
  insert into _dash_tmp_mine select distinct ta.class_id, ta.subject_id from teacher_assignments ta where ta.teacher_id = tid and ta.academic_year_id = y;

  select coalesce(array_agg(distinct x), '{}') into classes_ids from (
    select class_id x from _dash_tmp_mine union select class_id from _class_years where year_id = y and teacher_id = me) q;

  -- my classes, with how many learners each
  select coalesce(jsonb_agg(jsonb_build_object('class_id', c.id, 'name', _dash_class_name(c.id, y),
      'learners', (select count(*) from students s where s.class_id = c.id and s.status = 'Active' and not coalesce(s.is_deleted, false)),
      'class_teacher', exists (select 1 from _class_years cy where cy.class_id = c.id and cy.year_id = y and cy.teacher_id = me),
      'subjects', (select coalesce(jsonb_agg(sb.name order by sb.sort_order), '[]'::jsonb) from _dash_tmp_mine mm join _subjects sb on sb.id = mm.subject_id where mm.class_id = c.id)) order by c.sort_order), '[]'::jsonb)
    into mine from _classes c where c.id = any (classes_ids);

  -- my assessments this term, with marks entered against marks expected
  create temp table if not exists _dash_tmp_ass (aid bigint, class_id bigint, subject_id bigint, atype text, aname text, mx numeric, locked boolean, d date, entered int, total int) on commit drop;
  truncate _dash_tmp_ass;
  insert into _dash_tmp_ass
    select a.id, a.class_id, a.subject_id, a.assessment_type, a.assessment_name, a.max_marks, coalesce(a.is_locked, false), coalesce(a.date, a.recorded_at),
           (select count(*) from marks m join students s on s.id = m.student_id where m.assessment_id = a.id and s.status = 'Active' and s.class_id = a.class_id),
           (select count(*) from students s where s.class_id = a.class_id and s.status = 'Active' and not coalesce(s.is_deleted, false))
      from assessments a join _dash_tmp_mine mm on mm.class_id = a.class_id and mm.subject_id = a.subject_id
     where a.term_id = t.id;

  select coalesce(jsonb_agg(jsonb_build_object('id', aid, 'class', _dash_class_name(class_id, y), 'class_id', class_id, 'subject', (select name from _subjects where id = subject_id),
      'type', atype, 'name', aname, 'max', mx, 'locked', locked, 'date', d, 'entered', entered, 'total', total) order by class_id, d nulls last, aid), '[]'::jsonb) into asm from _dash_tmp_ass;

  select jsonb_build_object(
      'learners', (select count(*) from students s where s.class_id = any (classes_ids) and s.status = 'Active' and not coalesce(s.is_deleted, false)),
      'classes', coalesce(array_length(classes_ids, 1), 0),
      'assessments', (select count(*) from _dash_tmp_ass),
      'complete', (select count(*) from _dash_tmp_ass where total > 0 and entered >= total),
      'locked', (select count(*) from _dash_tmp_ass where locked),
      'entered', (select coalesce(sum(entered), 0) from _dash_tmp_ass),
      'slots', (select coalesce(sum(total), 0) from _dash_tmp_ass),
      'average', (select round(avg(m.score / a.aa * 100), 1) from marks m join (select aid, mx aa from _dash_tmp_ass where mx > 0 and atype is distinct from 'Welcoming Test') a on a.aid = m.assessment_id),
      'marks_today', (select count(*) from marks m join _dash_tmp_ass a on a.aid = m.assessment_id where (m.entered_at at time zone 'Africa/Kigali')::date = today))
    into kp;

  -- marks per subject
  select coalesce(jsonb_agg(jsonb_build_object('subject', nm, 'entered', e, 'total', tt) order by nm), '[]'::jsonb) into subj from (
    select (select name from _subjects where id = subject_id) nm, sum(entered) e, sum(total) tt from _dash_tmp_ass group by subject_id) q;

  -- grades of my learners (average over my assessments)
  create temp table if not exists _dash_tmp_g (avg_pct numeric) on commit drop; truncate _dash_tmp_g;
  insert into _dash_tmp_g select avg(m.score / a.mx * 100) from marks m join _dash_tmp_ass a on a.aid = m.assessment_id join students s on s.id = m.student_id
    where s.status = 'Active' and a.atype is distinct from 'Welcoming Test' and a.mx > 0 group by m.student_id;
  select jsonb_build_object('learners', (select count(*) from _dash_tmp_g), 'bands', coalesce((select jsonb_agg(jsonb_build_object('grade', g.grade, 'min', g.min_pct, 'max', g.max_pct,
      'n', (select count(*) from _dash_tmp_g v where v.avg_pct >= g.min_pct and not exists (select 1 from _dash_scale(y) h where h.min_pct > g.min_pct and v.avg_pct >= h.min_pct))) order by g.min_pct desc) from _dash_scale(y) g), '[]'::jsonb))
    into grades;

  -- today's timetable (Monday to Friday)
  select coalesce(jsonb_agg(jsonb_build_object('time', ts.time_slot, 'class', _dash_class_name(ts.class_id, y), 'class_id', ts.class_id, 'subject', (select name from _subjects where id = ts.subject_id),
      'room', ts.room,
      'pending', (select coalesce(sum(greatest(total - entered, 0)), 0) from _dash_tmp_ass a where a.class_id = ts.class_id and a.subject_id = ts.subject_id),
      'attendance_taken', exists (select 1 from _attendance ar where ar.class_id = ts.class_id and ar.on_date = today)) order by ts.time_slot), '[]'::jsonb)
    into todayc from timetable_slots ts where ts.teacher_id = tid and ts.academic_year_id = y and ts.day = trim(to_char(today, 'Day'));

  -- attendance for the classes where I am the class teacher
  select coalesce(jsonb_agg(jsonb_build_object('class', _dash_class_name(cy.class_id, y), 'class_id', cy.class_id,
      'taken', exists (select 1 from _attendance ar where ar.class_id = cy.class_id and ar.on_date = today),
      'present', (select count(*) from _attendance ar where ar.class_id = cy.class_id and ar.on_date = today and ar.status in ('present', 'late')),
      'absent', (select count(*) from _attendance ar where ar.class_id = cy.class_id and ar.on_date = today and ar.status = 'absent'),
      'last_day', (select max(on_date) from _attendance ar where ar.class_id = cy.class_id and ar.on_date <= today))), '[]'::jsonb)
    into att from _class_years cy where cy.year_id = y and cy.teacher_id = me;

  -- notices: assessments the office locked, and what happened to my change requests
  select coalesce(jsonb_agg(n order by (n ->> 'at') desc), '[]'::jsonb) into notes from (
    select jsonb_build_object('kind', 'request', 'status', r.status, 'text', r.target_label, 'note', r.decision_note, 'at', coalesce(r.decided_at, r.created_at)) n
      from _edit_requests r where r.requested_by = me and r.status in ('approved', 'rejected') and r.decided_at > now() - interval '30 days'
     order by r.decided_at desc limit 4) q;

  return jsonb_build_object('generated', now(), 'year_id', y, 'term', case when t.id is null then null else jsonb_build_object('id', t.id, 'name', t.name, 'start', t.start_date, 'end', t.end_date,
      'days_total', greatest(t.end_date - t.start_date, 1), 'days_done', greatest(least(today - t.start_date, t.end_date - t.start_date), 0), 'days_left', greatest(t.end_date - today, 0)) end,
    'found', tid is not null, 'weekday', trim(to_char(today, 'Day')), 'kpi', kp, 'classes', mine, 'assessments', asm, 'subjects', subj, 'grades', grades,
    'today', todayc, 'attendance', att, 'notices', notes);
end $$;

commit;
notify pgrst, 'reload schema';
select 'ok: 025_dashboards_attendance' as result;
