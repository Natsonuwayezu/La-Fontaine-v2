-- 030  The dashboards now read the new finance tables (same figures as the Balances page).
-- Run after 025, 026, 027 and 028. Safe to run twice. Nothing in the old tables is changed.
begin;

create or replace function _dash_finance(p_year bigint default null, p_term bigint default null, p_class bigint default null, p_category bigint default null) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  y bigint := _dash_year(p_year);
  t _terms := case when p_term is null then null else _dash_term(_dash_year(p_year), p_term) end;
  today date := (now() at time zone 'Africa/Kigali')::date;
  yr jsonb; kp jsonb; cls jsonb; trend jsonb; rec jsonb; tod jsonb; od jsonb; sev jsonb; meth jsonb; cats jsonb; opts jsonb;
  pf date := case when t.id is null then null else t.start_date end;
  pt date := case when t.id is null then null else t.end_date end;
begin
  if _role() not in ('accountant', 'admin', 'super_admin') then raise exception 'NOT_ALLOWED: this dashboard is for the finance office'; end if;
  select jsonb_build_object('id', id, 'name', name) into yr from _years where id = y;

  -- the fee rows this view is about (one row per learner per fee): what is due after waivers, and what was allocated to it
  create temp table if not exists _dash_tmp_fee (student_id bigint, class_id bigint, cat bigint, amount numeric, paid numeric, waived boolean, due date, wv numeric) on commit drop;
  truncate _dash_tmp_fee;
  insert into _dash_tmp_fee
    select f.student_id, e.class_id, f.fee_type_id, f.amount - f.waived_amount, coalesce(a.paid, 0), false, f.due_date, f.waived_amount
      from _fees f join _students s on s.id = f.student_id and s.deleted_at is null
      left join _enrollments e on e.student_id = f.student_id and e.year_id = f.year_id
      left join (select pa.fee_id, sum(pa.amount) paid from _payment_allocations pa join _payments p on p.id = pa.payment_id and p.status = 'valid' group by 1) a on a.fee_id = f.id
     where f.year_id = y and f.status = 'active' and (p_term is null or f.term_id = p_term) and (p_class is null or e.class_id = p_class) and (p_category is null or f.fee_type_id = p_category);

  -- per learner, whole year: what is due and what was paid (credit counts), the same figures as the Balances page
  create temp table if not exists _dash_tmp_lb (student_id bigint, class_id bigint, due numeric, paid numeric) on commit drop;
  truncate _dash_tmp_lb;
  insert into _dash_tmp_lb
    select s.id, e.class_id, coalesce(f.due, 0), coalesce(p.paid, 0)
      from _students s left join _enrollments e on e.student_id = s.id and e.year_id = y
      left join (select student_id, sum(amount - waived_amount) due from _fees where year_id = y and status = 'active' group by 1) f on f.student_id = s.id
      left join (select student_id, sum(amount) paid from _payments where year_id = y and status = 'valid' group by 1) p on p.student_id = s.id
     where s.deleted_at is null and (p_class is null or e.class_id = p_class) and (f.due is not null or p.paid is not null);

  -- receipts in this view (reversed ones are left out)
  create temp table if not exists _dash_tmp_pay (id bigint, student_id bigint, class_id bigint, d date, ts timestamptz, amount numeric, method text, receipt text, by_name text) on commit drop;
  truncate _dash_tmp_pay;
  insert into _dash_tmp_pay
    select p.id, p.student_id, e.class_id, p.paid_on, p.created_at, p.amount,
           case p.method when 'cash' then 'Cash' when 'mobile_money' then 'Mobile Money' when 'bank_transfer' then 'Bank Transfer' else 'Other' end, p.receipt_no, p.received_by
      from _payments p left join _enrollments e on e.student_id = p.student_id and e.year_id = p.year_id
     where p.kind = 'receipt' and p.status = 'valid' and p.year_id = y and (p_class is null or e.class_id = p_class);

  select jsonb_build_object(
      'expected',  coalesce(sum(amount), 0),
      'collected', case when (p_term is not null or p_category is not null) then coalesce(sum(paid), 0) else (select coalesce(sum(paid), 0) from _dash_tmp_lb) end,
      'pending',   case when (p_term is not null or p_category is not null) then coalesce(sum(greatest(amount - paid, 0)), 0) else (select coalesce(sum(greatest(due - paid, 0)), 0) from _dash_tmp_lb) end,
      'waived',    coalesce(sum(wv), 0),
      'waived_n',  count(distinct student_id) filter (where wv > 0),
      'learners',  count(distinct student_id),
      'with_balance', case when (p_term is not null or p_category is not null) then count(distinct student_id) filter (where amount - paid > 0) else (select count(*) from _dash_tmp_lb where due - paid > 0) end,
      'overdue_n', count(distinct student_id) filter (where amount - paid > 0 and due < today),
      'overdue',   coalesce(sum(greatest(amount - paid, 0)) filter (where due < today), 0),
      'paid_up',   case when (p_term is not null or p_category is not null) then (select count(*) from (select student_id from _dash_tmp_fee group by student_id having sum(amount - paid) <= 0) z) else (select count(*) from _dash_tmp_lb where due > 0 and paid >= due) end)
    into kp from _dash_tmp_fee;
  kp := kp || jsonb_build_object(
      'today',   (select coalesce(sum(amount), 0) from _dash_tmp_pay where d = today),
      'today_n', (select count(*) from _dash_tmp_pay where d = today),
      'yesterday', (select coalesce(sum(amount), 0) from _dash_tmp_pay where d = today - 1),
      'month',   (select coalesce(sum(amount), 0) from _dash_tmp_pay where date_trunc('month', d) = date_trunc('month', today)),
      'last_month', (select coalesce(sum(amount), 0) from _dash_tmp_pay where date_trunc('month', d) = date_trunc('month', today) - interval '1 month'));

  -- by class
  select coalesce(jsonb_agg(obj order by so), '[]'::jsonb) into cls from (
    select c.sort_order so, jsonb_build_object('class_id', c.id, 'name', _dash_class_name(c.id, y),
        'expected', coalesce(sum(f.amount), 0),
        'collected', case when (p_term is not null or p_category is not null) then coalesce(sum(f.paid), 0) else (select coalesce(sum(l.paid), 0) from _dash_tmp_lb l where l.class_id = c.id) end,
        'balance', case when (p_term is not null or p_category is not null) then coalesce(sum(greatest(f.amount - f.paid, 0)), 0) else (select coalesce(sum(greatest(l.due - l.paid, 0)), 0) from _dash_tmp_lb l where l.class_id = c.id) end,
        'learners', count(distinct f.student_id),
        'with_balance', case when (p_term is not null or p_category is not null) then count(distinct f.student_id) filter (where f.amount - f.paid > 0) else (select count(*) from _dash_tmp_lb l where l.class_id = c.id and l.due - l.paid > 0) end) obj
      from _classes c left join _dash_tmp_fee f on f.class_id = c.id
     where exists (select 1 from _class_years cy where cy.class_id = c.id and cy.year_id = y) and (p_class is null or c.id = p_class)
     group by c.id, c.sort_order) q;

  -- six months of money coming in
  select coalesce(jsonb_agg(jsonb_build_object('month', to_char(m, 'YYYY-MM'), 'label', to_char(m, 'Mon'), 'amount', (select coalesce(sum(amount), 0) from _dash_tmp_pay where date_trunc('month', d) = m), 'n', (select count(*) from _dash_tmp_pay where date_trunc('month', d) = m)) order by m), '[]'::jsonb)
    into trend from generate_series(date_trunc('month', today) - interval '5 months', date_trunc('month', today), interval '1 month') m;

  -- latest payments, and today's
  select coalesce(jsonb_agg(jsonb_build_object('date', d, 'time', to_char(ts at time zone 'Africa/Kigali', 'HH24:MI'), 'student', nm, 'class', cn, 'amount', amount, 'method', method, 'receipt', receipt, 'by', by_name) order by d desc, ts desc), '[]'::jsonb) into rec from (
    select p.d, p.ts, p.amount, p.method, p.receipt, p.by_name, s.first_name || ' ' || s.last_name nm, _dash_class_name(p.class_id, y) cn
      from _dash_tmp_pay p left join _students s on s.id = p.student_id order by p.d desc, p.ts desc limit 10) q;
  select coalesce(jsonb_agg(jsonb_build_object('time', to_char(ts at time zone 'Africa/Kigali', 'HH24:MI'), 'student', nm, 'class', cn, 'amount', amount, 'method', method, 'by', by_name) order by ts desc), '[]'::jsonb) into tod from (
    select p.ts, p.amount, p.method, p.by_name, s.first_name || ' ' || s.last_name nm, _dash_class_name(p.class_id, y) cn
      from _dash_tmp_pay p left join _students s on s.id = p.student_id where p.d = today order by p.ts desc limit 8) q;

  -- who owes money that was already due
  create temp table if not exists _dash_tmp_od (student_id bigint, class_id bigint, bal numeric, days int) on commit drop; truncate _dash_tmp_od;
  insert into _dash_tmp_od select student_id, max(class_id), sum(amount - paid), (today - min(due))::int
    from _dash_tmp_fee where amount - paid > 0 and due < today group by student_id;
  select jsonb_build_object(
      'critical', jsonb_build_object('n', count(*) filter (where days >= 45), 'amount', coalesce(sum(bal) filter (where days >= 45), 0)),
      'high',     jsonb_build_object('n', count(*) filter (where days between 30 and 44), 'amount', coalesce(sum(bal) filter (where days between 30 and 44), 0)),
      'medium',   jsonb_build_object('n', count(*) filter (where days between 14 and 29), 'amount', coalesce(sum(bal) filter (where days between 14 and 29), 0)),
      'recent',   jsonb_build_object('n', count(*) filter (where days < 14), 'amount', coalesce(sum(bal) filter (where days < 14), 0))) into sev from _dash_tmp_od;
  select coalesce(jsonb_agg(jsonb_build_object('student_id', o.student_id, 'name', s.first_name || ' ' || s.last_name, 'class', _dash_class_name(o.class_id, y), 'balance', o.bal, 'days', o.days,
      'phone', (select gg.phone from _student_guardians sg join _guardians gg on gg.id = sg.guardian_id where sg.student_id = s.id order by sg.is_primary desc, sg.guardian_id limit 1), 'severity', case when o.days >= 45 then 'critical' when o.days >= 30 then 'high' when o.days >= 14 then 'medium' else 'recent' end) order by o.days desc, o.bal desc), '[]'::jsonb)
    into od from (select * from _dash_tmp_od order by days desc, bal desc limit 8) o join _students s on s.id = o.student_id;

  -- how people pay, and what for
  select coalesce(jsonb_agg(jsonb_build_object('method', method, 'amount', a, 'n', n) order by a desc), '[]'::jsonb) into meth from (
    select method, sum(amount) a, count(*) n from _dash_tmp_pay where (pf is null or d between pf and pt) group by method) q;
  select coalesce(jsonb_agg(jsonb_build_object('id', cid, 'name', nm, 'expected', e, 'collected', c) order by e desc), '[]'::jsonb) into cats from (
    select f.cat cid, coalesce(fc.name, 'Other') nm, sum(f.amount) filter (where not f.waived) e, sum(f.paid) filter (where not f.waived) c
      from _dash_tmp_fee f left join _fee_types fc on fc.id = f.cat group by f.cat, fc.name having sum(f.amount) filter (where not f.waived) > 0) q;

  -- what the filter boxes can offer
  select jsonb_build_object(
      'terms', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name) order by term_number) from _terms where year_id = y), '[]'::jsonb),
      'classes', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', _dash_class_name(c.id, y)) order by c.sort_order) from _classes c where exists (select 1 from _class_years cy where cy.class_id = c.id and cy.year_id = y)), '[]'::jsonb),
      'categories', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name) order by sort_order, name) from _fee_types where not is_retired), '[]'::jsonb)) into opts;

  return jsonb_build_object('generated', now(), 'year', yr, 'term', case when t.id is null then null else jsonb_build_object('id', t.id, 'name', t.name) end,
    'kpi', kp, 'classes', cls, 'trend', trend, 'recent', rec, 'today', tod, 'overdue', od, 'severity', sev, 'methods', meth, 'categories', cats, 'options', opts);
end $$;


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


grant execute on function _dash_finance(bigint, bigint, bigint, bigint), _dash_school(bigint) to anon, authenticated;

commit;
notify pgrst, 'reload schema';
select 'ok: 030_dashboards_finance' as result;
