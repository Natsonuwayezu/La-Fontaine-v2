-- 023_attendance.sql
-- Stage 8: daily attendance. One row per learner per school day. TEST database only. Run after 022. Safe to run twice.
-- Who may do what:
--   take / change a register ... the class teacher of that class this year, and the super administrator
--   look at registers/reports ... the same people, plus the administrator (who reviews and enters nothing)
-- A day outside a term, a future day, or a locked/completed term is refused by the database, not only by the page.
-- Attendance rate = (present + late) / (present + late + absent). "Excused" days are left out of the rate.
begin;

-- ───────── 1. the table ─────────
create table if not exists _attendance (
  id          bigserial primary key,
  year_id     bigint not null references _years(id),
  term_id     bigint not null references _terms(id),
  class_id    bigint not null references _classes(id),
  student_id  bigint not null references _students(id),
  on_date     date   not null,
  status      text   not null check (status in ('present', 'absent', 'late', 'excused')),
  reason      text   check (reason is null or char_length(reason) <= 200),
  recorded_by bigint references _users(id),
  old_id      uuid unique,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (student_id, on_date)
);
create index if not exists _attendance_class_day on _attendance (class_id, on_date);
create index if not exists _attendance_term on _attendance (term_id, class_id);
alter table _attendance enable row level security;
revoke all on _attendance from anon, authenticated;
revoke all on sequence _attendance_id_seq from anon, authenticated;

drop trigger if exists _attendance_guard on _attendance;
create trigger _attendance_guard before insert or update or delete on _attendance for each row execute function _guard_locked('term_id', '');
drop trigger if exists _attendance_touch on _attendance;
create trigger _attendance_touch before update on _attendance for each row execute function _touch_updated_at();
-- the first entry is recorded by created_at / recorded_by; only CHANGES and deletions go in the audit log
drop trigger if exists _attendance_audit on _attendance;
create trigger _attendance_audit after update or delete on _attendance for each row execute function _audit_trigger();

-- a correction to a locked term goes through Approvals like every other locked record
insert into _edit_targets (table_name, id_column, columns_ok, label) values ('_attendance', 'id', array['status', 'reason'], 'Attendance record')
on conflict (table_name) do update set columns_ok = excluded.columns_ok, label = excluded.label;

-- ───────── 2. who may do what ─────────
create or replace function _att_today() returns date language sql stable as $$ select (now() at time zone 'Africa/Kigali')::date $$;

create or replace function _att_can_take(p_class bigint, p_year bigint) returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select case _role()
           when 'super_admin' then true
           when 'teacher' then exists (select 1 from _class_years cy where cy.class_id = p_class and cy.year_id = p_year and cy.teacher_id = _caller_id())
           else false end
$$;

create or replace function _att_can_view(p_class bigint, p_year bigint) returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select case when _role() in ('super_admin', 'admin') then true else _att_can_take(p_class, p_year) end
$$;

-- ───────── 3. what the pages need before they start ─────────
create or replace function _att_options(p_year bigint default null) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare y bigint := _p_year(p_year); res jsonb;
begin
  if _role() not in ('super_admin', 'admin', 'teacher') then raise exception 'NOT_ALLOWED: attendance is for teachers and administrators'; end if;
  select jsonb_build_object(
    'year', (select jsonb_build_object('id', id, 'name', name, 'is_active', is_active) from _years where id = y),
    'today', _att_today(),
    'role', _role(),
    'terms', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'status', t.status, 'start', t.start_date, 'end', t.end_date) order by t.term_number) from _terms t where t.year_id = y), '[]'::jsonb),
    'classes', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'name', _p_class_name(c.id, y), 'level', c.level, 'can_take', _att_can_take(c.id, y),
               'learners', (select count(*) from _enrollments e join _students s on s.id = e.student_id and s.deleted_at is null where e.class_id = c.id and e.year_id = y and e.status <> 'left')) order by c.sort_order, c.id)
        from _class_years cy join _classes c on c.id = cy.class_id where cy.year_id = y and _att_can_view(c.id, y)), '[]'::jsonb)
  ) into res;
  return res;
end $$;

-- ───────── 4. the register of one class for one day ─────────
create or replace function _att_sheet(p_class bigint, p_date date) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare t _terms; y bigint; why text; today date := _att_today(); prev date; res jsonb;
begin
  select * into t from _terms where p_date between start_date and end_date order by year_id desc limit 1;
  y := coalesce(t.year_id, _p_year(null));
  if not _att_can_view(p_class, y) then raise exception 'NOT_ALLOWED: this is not your class'; end if;
  if t.id is null then why := 'That date is outside the school terms.';
  elsif p_date > today then why := 'The register cannot be taken for a future day.';
  else why := _lock_reason(t.year_id, t.id); end if;
  select max(on_date) into prev from _attendance where class_id = p_class and on_date < p_date;
  select jsonb_build_object(
    'class_id', p_class, 'class_name', _p_class_name(p_class, y), 'date', p_date, 'weekend', extract(isodow from p_date) > 5,
    'term', case when t.id is null then null else jsonb_build_object('id', t.id, 'name', t.name) end,
    'can_take', _att_can_take(p_class, y) and why is null, 'view_only', not _att_can_take(p_class, y), 'why', why,
    'taken', exists (select 1 from _attendance where class_id = p_class and on_date = p_date),
    'taken_at', (select max(updated_at) from _attendance where class_id = p_class and on_date = p_date),
    'taken_by', (select u.name from _users u where u.id = (select recorded_by from _attendance where class_id = p_class and on_date = p_date order by updated_at desc limit 1)),
    'previous', prev,
    'recent', coalesce((select jsonb_agg(jsonb_build_object('date', d::date, 'taken', exists (select 1 from _attendance a where a.class_id = p_class and a.on_date = d::date)) order by d desc)
                          from generate_series(today - 13, today, interval '1 day') d where extract(isodow from d) <= 5
                           and exists (select 1 from _terms tt where tt.year_id = y and d::date between tt.start_date and tt.end_date)), '[]'::jsonb),
    'learners', coalesce((
      select jsonb_agg(jsonb_build_object('student_id', s.id, 'code', s.student_code, 'name', s.last_name || ' ' || s.first_name, 'gender', s.gender,
               'status', a.status, 'reason', a.reason,
               'absent_term', (select count(*) from _attendance x where x.student_id = s.id and x.term_id = t.id and x.status = 'absent'),
               'absent_before', exists (select 1 from _attendance x where x.student_id = s.id and x.on_date = prev and x.status = 'absent')) order by s.last_name, s.first_name, s.id)
        from _students s
        left join _attendance a on a.student_id = s.id and a.on_date = p_date
       where s.deleted_at is null and (a.class_id = p_class
          or exists (select 1 from _enrollments e where e.student_id = s.id and e.class_id = p_class and e.year_id = y and e.status <> 'left'))), '[]'::jsonb)
  ) into res;
  return res;
end $$;

-- p_rows: [{ student_id, status: present|absent|late|excused, reason }]
create or replace function _att_save(p_class bigint, p_date date, p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare t _terms; r jsonb; sid bigint; st text; rs text; n int := 0; why text; me bigint := _caller_id();
        cp int := 0; ca int := 0; cl int := 0; ce int := 0;
begin
  select * into t from _terms where p_date between start_date and end_date order by year_id desc limit 1;
  if t.id is null then raise exception 'INVALID: that date is outside the school terms'; end if;
  if not _att_can_take(p_class, t.year_id) then raise exception 'NOT_ALLOWED: only the class teacher can take this register'; end if;
  if p_date > _att_today() then raise exception 'INVALID: the register cannot be taken for a future day'; end if;
  why := _lock_reason(t.year_id, t.id);
  if why is not null then raise exception 'LOCKED: %', why; end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 then raise exception 'INVALID: nothing to save'; end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    sid := (r ->> 'student_id')::bigint; st := coalesce(nullif(r ->> 'status', ''), 'present'); rs := nullif(btrim(coalesce(r ->> 'reason', '')), '');
    if st not in ('present', 'absent', 'late', 'excused') then raise exception 'INVALID: unknown status %', st; end if;
    if st = 'present' then rs := null; end if;
    if rs is not null and char_length(rs) > 200 then rs := left(rs, 200); end if;
    if not exists (select 1 from _enrollments e join _students s on s.id = e.student_id and s.deleted_at is null
                    where e.student_id = sid and e.class_id = p_class and e.year_id = t.year_id and e.status <> 'left') then
      raise exception 'INVALID: a learner in the list is not in this class';
    end if;
    insert into _attendance (year_id, term_id, class_id, student_id, on_date, status, reason, recorded_by)
      values (t.year_id, t.id, p_class, sid, p_date, st, rs, me)
    on conflict (student_id, on_date) do update set status = excluded.status, reason = excluded.reason, class_id = excluded.class_id, recorded_by = me;
    n := n + 1;
    if st = 'present' then cp := cp + 1; elsif st = 'absent' then ca := ca + 1; elsif st = 'late' then cl := cl + 1; else ce := ce + 1; end if;
  end loop;
  return jsonb_build_object('saved', n, 'present', cp, 'absent', ca, 'late', cl, 'excused', ce);
end $$;

-- ───────── 5. reports ─────────
-- p_class null: the whole school (administrators). p_class set: one class in detail.
create or replace function _att_report(p_year bigint default null, p_term bigint default null, p_class bigint default null) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare y bigint := _p_year(p_year); t _terms; today date := _att_today(); res jsonb;
begin
  if _role() not in ('super_admin', 'admin', 'teacher') then raise exception 'NOT_ALLOWED: attendance is for teachers and administrators'; end if;
  select * into t from _terms where year_id = y and (id = p_term or (p_term is null and status = 'active')) order by term_number desc limit 1;
  if t.id is null then select * into t from _terms where year_id = y order by term_number desc limit 1; end if;
  if t.id is null then raise exception 'NOT_FOUND: this year has no terms'; end if;

  if p_class is not null then
    if not _att_can_view(p_class, y) then raise exception 'NOT_ALLOWED: this is not your class'; end if;
    with cl as (
      select s.id, s.student_code, s.last_name || ' ' || s.first_name as name, s.gender
        from _enrollments e join _students s on s.id = e.student_id and s.deleted_at is null
       where e.class_id = p_class and e.year_id = y and e.status <> 'left'),
    last3 as (select on_date from (select distinct on_date from _attendance where class_id = p_class and term_id = t.id order by on_date desc limit 3) q),
    cnt as (
      select a.student_id, count(*) filter (where status = 'present') p, count(*) filter (where status = 'absent') a, count(*) filter (where status = 'late') l,
             count(*) filter (where status = 'excused') e, max(on_date) filter (where status = 'absent') last_absent
        from _attendance a where a.class_id = p_class and a.term_id = t.id group by 1),
    streak as (select a.student_id from _attendance a join last3 l3 on l3.on_date = a.on_date where a.class_id = p_class and a.status = 'absent' group by 1 having count(*) = 3 and (select count(*) from last3) = 3)
    select jsonb_build_object(
      'term', jsonb_build_object('id', t.id, 'name', t.name), 'class_id', p_class, 'class_name', _p_class_name(p_class, y), 'today', today,
      'days_taken', (select count(distinct on_date) from _attendance where class_id = p_class and term_id = t.id),
      'learners', coalesce((select jsonb_agg(jsonb_build_object('student_id', c.id, 'code', c.student_code, 'name', c.name, 'gender', c.gender,
                   'present', coalesce(n.p, 0), 'absent', coalesce(n.a, 0), 'late', coalesce(n.l, 0), 'excused', coalesce(n.e, 0), 'last_absent', n.last_absent,
                   'rate', case when coalesce(n.p, 0) + coalesce(n.a, 0) + coalesce(n.l, 0) = 0 then null else round((coalesce(n.p, 0) + coalesce(n.l, 0))::numeric * 100 / (coalesce(n.p, 0) + coalesce(n.a, 0) + coalesce(n.l, 0)), 1) end,
                   'streak', exists (select 1 from streak sk where sk.student_id = c.id)) order by c.name)
                   from cl c left join cnt n on n.student_id = c.id), '[]'::jsonb),
      'days', coalesce((select jsonb_agg(jsonb_build_object('date', d.on_date, 'present', d.p, 'absent', d.a, 'late', d.l, 'excused', d.e) order by d.on_date desc)
                          from (select on_date, count(*) filter (where status = 'present') p, count(*) filter (where status = 'absent') a, count(*) filter (where status = 'late') l, count(*) filter (where status = 'excused') e
                                  from _attendance where class_id = p_class and term_id = t.id group by 1) d), '[]'::jsonb)
    ) into res;
    return res;
  end if;

  if _role() not in ('super_admin', 'admin') then raise exception 'NOT_ALLOWED: choose your class'; end if;
  with cls as (select c.id, c.sort_order, _p_class_name(c.id, y) as name from _class_years cy join _classes c on c.id = cy.class_id where cy.year_id = y),
  lrn as (select e.class_id, count(*) n from _enrollments e join _students s on s.id = e.student_id and s.deleted_at is null where e.year_id = y and e.status <> 'left' group by 1),
  agg as (select class_id, count(distinct on_date) days, count(*) filter (where status = 'present') p, count(*) filter (where status = 'absent') a, count(*) filter (where status = 'late') l,
                 count(*) filter (where status = 'excused') e, max(on_date) last_taken, bool_or(on_date = today) taken_today
            from _attendance where term_id = t.id group by 1),
  d as (select class_id, on_date, dense_rank() over (partition by class_id order by on_date desc) rk from (select distinct class_id, on_date from _attendance where term_id = t.id) z),
  risk as (select a.student_id, a.class_id from _attendance a join d on d.class_id = a.class_id and d.on_date = a.on_date and d.rk <= 3
            join _enrollments en on en.student_id = a.student_id and en.class_id = a.class_id and en.year_id = y and en.status <> 'left'
            where a.status = 'absent' group by 1, 2 having count(*) = 3),
  daily as (select on_date, count(*) filter (where status = 'present') p, count(*) filter (where status = 'absent') a, count(*) filter (where status = 'late') l, count(*) filter (where status = 'excused') e
              from _attendance where term_id = t.id group by 1)
  select jsonb_build_object(
    'term', jsonb_build_object('id', t.id, 'name', t.name, 'status', t.status), 'today', today,
    'classes', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'learners', coalesce(l.n, 0), 'days', coalesce(g.days, 0),
                'present', coalesce(g.p, 0), 'absent', coalesce(g.a, 0), 'late', coalesce(g.l, 0), 'excused', coalesce(g.e, 0), 'last_taken', g.last_taken, 'taken_today', coalesce(g.taken_today, false),
                'rate', case when coalesce(g.p, 0) + coalesce(g.a, 0) + coalesce(g.l, 0) = 0 then null else round((coalesce(g.p, 0) + coalesce(g.l, 0))::numeric * 100 / (coalesce(g.p, 0) + coalesce(g.a, 0) + coalesce(g.l, 0)), 1) end,
                'at_risk', (select count(*) from risk r where r.class_id = c.id)) order by c.sort_order, c.id)
                from cls c left join lrn l on l.class_id = c.id left join agg g on g.class_id = c.id), '[]'::jsonb),
    'daily', coalesce((select jsonb_agg(jsonb_build_object('date', on_date, 'present', p, 'absent', a, 'late', l, 'excused', e,
                'rate', case when p + a + l = 0 then null else round((p + l)::numeric * 100 / (p + a + l), 1) end) order by on_date) from daily), '[]'::jsonb),
    'at_risk', coalesce((select jsonb_agg(jsonb_build_object('student_id', s.id, 'name', s.last_name || ' ' || s.first_name, 'class_id', r.class_id, 'class_name', _p_class_name(r.class_id, y)) order by _p_class_name(r.class_id, y), s.last_name)
                           from risk r join _students s on s.id = r.student_id), '[]'::jsonb)
  ) into res;
  return res;
end $$;

grant execute on function _att_today(), _att_can_take(bigint, bigint), _att_can_view(bigint, bigint), _att_options(bigint), _att_sheet(bigint, date), _att_save(bigint, date, jsonb), _att_report(bigint, bigint, bigint) to anon, authenticated;

commit;
notify pgrst, 'reload schema';
select 'ok: 023_attendance' as result;
