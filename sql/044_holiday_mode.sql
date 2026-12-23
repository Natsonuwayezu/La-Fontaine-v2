-- 044  Holiday mode. A holiday period is "the holidays after Term N" (identified by that term). Classes, subjects, teachers,
--      learners, assessments and marks of the holiday programme belong to one period. Learners of Primary 3 to 6 are registered
--      automatically when a term ends, then wait for approval (register with the holiday fee, register only, or reject).
--      A holiday fee line waits as 'pending' (not in any balance) until approved; paying it approves it.
-- Run after 028, 034 and 037. Safe to run twice.
begin;

-- ───────── 1. columns ─────────
do $$ declare c text; begin
  for c in select conname from pg_constraint where conrelid = '_fees'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%status%' loop
    execute format('alter table _fees drop constraint %I', c);
  end loop;
end $$;
alter table _fees add constraint _fees_status_check check (status in ('active', 'cancelled', 'pending'));
alter table _fees add column if not exists hs_enrollment_id bigint;
create index if not exists _fees_hs_enrol on _fees (hs_enrollment_id) where hs_enrollment_id is not null;
alter table _fee_types add column if not exists applies_holiday boolean not null default false;

alter table _hs_classes add column if not exists after_term_id bigint references _terms(id);
update _hs_classes c set after_term_id = coalesce(
    (select t.id from _terms t where t.end_date is not null and t.end_date < c.created_at::date order by t.end_date desc limit 1),
    (select t.id from _terms t where t.year_id = c.year_id order by t.term_number desc limit 1))
  where c.after_term_id is null;
do $$ declare c text; begin
  for c in select conname from pg_constraint where conrelid = '_hs_classes'::regclass and contype = 'u' loop
    execute format('alter table _hs_classes drop constraint %I', c);
  end loop;
end $$;
create unique index if not exists _hs_classes_period_name on _hs_classes (after_term_id, lower(name));

alter table _hs_enrollments add column if not exists approval text not null default 'approved' check (approval in ('pending', 'approved', 'rejected'));
alter table _hs_enrollments add column if not exists source text not null default 'manual' check (source in ('manual', 'auto'));
alter table _hs_enrollments add column if not exists fee_mode text check (fee_mode in ('with_fees', 'register_only', 'free'));
alter table _hs_enrollments add column if not exists home_class_id bigint references _classes(id);
alter table _hs_enrollments add column if not exists decided_by bigint references _users(id);
alter table _hs_enrollments add column if not exists decided_at timestamptz;

create table if not exists _hs_runs (after_term_id bigint primary key references _terms(id), ran_at timestamptz not null default now(), ran_by bigint references _users(id), added int not null default 0);
alter table _hs_runs enable row level security; revoke all on _hs_runs from anon, authenticated;

-- ───────── 2. periods ─────────
create or replace function _hs_period_info(p_after bigint) returns jsonb language sql stable security definer set search_path = public, extensions as $$
  select jsonb_build_object('after_term_id', t.id, 'year_id', t.year_id, 'year', y.name, 'name', 'Term ' || t.term_number || ' Holidays', 'term', t.name,
    'from', t.end_date + 1, 'to', (select n.start_date - 1 from _terms n where n.start_date > t.end_date order by n.start_date limit 1),
    'ended', t.end_date < _att_today())
  from _terms t join _years y on y.id = t.year_id where t.id = p_after
$$;
create or replace function _hs_cur_after() returns bigint language sql stable security definer set search_path = public, extensions as $$
  select coalesce((select id from _terms where end_date is not null and end_date < _att_today() order by end_date desc limit 1), (select id from _terms order by start_date limit 1))
$$;
create or replace function _hs_periods() returns jsonb language plpgsql stable security definer set search_path = public, extensions as $$
begin
  perform _hs_see();
  return coalesce((select jsonb_agg(_hs_period_info(t.id) || jsonb_build_object('current', t.id = _hs_cur_after(),
      'classes', (select count(*) from _hs_classes c where c.after_term_id = t.id),
      'learners', (select count(*) from _hs_enrollments e join _hs_classes c on c.id = e.class_id where c.after_term_id = t.id and e.is_active),
      'pending', (select count(*) from _hs_enrollments e join _hs_classes c on c.id = e.class_id where c.after_term_id = t.id and e.approval = 'pending')) order by t.end_date desc)
    from _terms t where t.end_date is not null), '[]'::jsonb);
end $$;
revoke all on function _hs_period_info(bigint), _hs_cur_after() from public, anon, authenticated;

-- ───────── 3. fee lines of one holiday enrolment ─────────
create or replace function _hs_fee_lines(p_enr bigint, p_status text) returns int language plpgsql security definer set search_path = public, extensions as $$
declare e record; t record; ty record; n int := 0;
begin
  select e0.id, e0.student_id, e0.home_class_id, hc.is_free, hc.after_term_id into e from _hs_enrollments e0 join _hs_classes hc on hc.id = e0.class_id where e0.id = p_enr;
  if e.id is null or e.is_free or e.home_class_id is null then return 0; end if;
  select * into t from _terms where id = e.after_term_id;
  for ty in select ft.id, pr.amount from _fee_types ft join _fee_prices pr on pr.fee_type_id = ft.id and pr.class_id = e.home_class_id and pr.year_id = t.year_id
             where ft.applies_holiday and not ft.is_retired and pr.amount > 0 loop
    if exists (select 1 from _fees f where f.hs_enrollment_id = p_enr and f.fee_type_id = ty.id and f.status in ('pending', 'active')) then continue; end if;
    insert into _fees (student_id, year_id, term_id, fee_type_id, amount, status, notes, hs_enrollment_id, created_by)
      values (e.student_id, t.year_id, t.id, ty.id, ty.amount, p_status, 'Holiday coaching · Term ' || t.term_number || ' Holidays', p_enr, _caller_id());
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function _hs_fee_lines(bigint, text) from public, anon, authenticated;

create or replace function _fee_holiday_flags() returns jsonb language plpgsql stable security definer set search_path = public, extensions as $$
begin
  if _role() not in ('super_admin', 'admin', 'accountant') then raise exception 'NOT_ALLOWED'; end if;
  return coalesce((select jsonb_object_agg(id::text, applies_holiday) from _fee_types), '{}'::jsonb);
end $$;
create or replace function _fee_holiday_set(p_type bigint, p_on boolean) returns boolean language plpgsql security definer set search_path = public, extensions as $$
begin
  if _role() <> 'super_admin' then raise exception 'NOT_ALLOWED: only the super administrator changes fee types'; end if;
  -- a holiday fee is never generated for the whole school, so it cannot also be compulsory
  update _fee_types set applies_holiday = coalesce(p_on, false), is_mandatory = case when coalesce(p_on, false) then false else is_mandatory end where id = p_type;
  if not found then raise exception 'NOT_FOUND: that fee type does not exist'; end if;
  return true;
end $$;

-- ───────── 4. options, classes, copy ─────────
drop function if exists _hs_options(bigint);
create or replace function _hs_options(p_after bigint default null) returns jsonb language plpgsql stable security definer set search_path = public, extensions as $$
declare a bigint := coalesce(p_after, _hs_cur_after()); r text := _role(); prev bigint;
begin
  perform _hs_see();
  select t.id into prev from _terms t where t.end_date < (select end_date from _terms where id = a) and exists (select 1 from _hs_classes c where c.after_term_id = t.id) order by t.end_date desc limit 1;
  return jsonb_build_object('role', r, 'can_manage', r in ('super_admin', 'admin'), 'period', _hs_period_info(a), 'prev_after', prev,
    'prev_name', case when prev is null then null else _hs_period_info(prev) ->> 'name' end,
    'ran', exists (select 1 from _hs_runs where after_term_id = a), 'pending', (select count(*) from _hs_enrollments e join _hs_classes c on c.id = e.class_id where c.after_term_id = a and e.approval = 'pending'),
    'classes', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'is_free', c.is_free, 'is_active', c.is_active,
        'learners', (select count(*) from _hs_enrollments e where e.class_id = c.id and e.is_active),
        'pending', (select count(*) from _hs_enrollments e where e.class_id = c.id and e.approval = 'pending'),
        'subjects', (select count(*) from _hs_subjects s where s.class_id = c.id and s.is_active),
        'no_teacher', (select count(*) from _hs_subjects s where s.class_id = c.id and s.is_active and not exists (select 1 from _hs_teaching t where t.subject_id = s.id))) order by c.name)
        from _hs_classes c where c.after_term_id = a and (r <> 'teacher' or exists (select 1 from _hs_teaching t where t.class_id = c.id and t.teacher_id = _caller_id()))), '[]'::jsonb),
    'teachers', case when r in ('super_admin', 'admin') then coalesce((select jsonb_agg(jsonb_build_object('id', u.id, 'name', u.name) order by u.name) from _users u where u.role = 'teacher' and u.is_active), '[]'::jsonb) else '[]'::jsonb end,
    'home_classes', case when r in ('super_admin', 'admin') then coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', _p_class_name(c.id, (select year_id from _terms where id = a))) order by c.sort_order, c.name)
        from _classes c join _class_years cy on cy.class_id = c.id and cy.year_id = (select year_id from _terms where id = a)), '[]'::jsonb) else '[]'::jsonb end);
end $$;

drop function if exists _hs_class_save(bigint, bigint, text, boolean);
create or replace function _hs_class_save(p_id bigint, p_after bigint, p_name text, p_free boolean default false) returns bigint
language plpgsql security definer set search_path = public, extensions as $$
declare n text := btrim(coalesce(p_name, '')); v bigint; y bigint;
begin
  perform _hs_manage();
  if n = '' then raise exception 'BAD_INPUT: give the class a name'; end if;
  select year_id into y from _terms where id = p_after;
  if p_id is null then
    if y is null then raise exception 'NOT_FOUND: choose the holiday period first'; end if;
    if exists (select 1 from _hs_classes where after_term_id = p_after and lower(name) = lower(n)) then raise exception 'CLASH: a class called % already exists in these holidays', n; end if;
    insert into _hs_classes (year_id, after_term_id, name, is_free) values (y, p_after, n, coalesce(p_free, false)) returning id into v;
  else
    update _hs_classes set name = n, is_free = coalesce(p_free, false) where id = p_id returning id into v;
    if v is null then raise exception 'NOT_FOUND: class not found'; end if;
  end if;
  return v;
end $$;

-- copy the classes, subjects and teachers (never learners or marks) of an earlier holiday into this one
create or replace function _hs_copy_from(p_from bigint, p_to bigint) returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare c record; nc bigint; nclass int := 0; nsub int := 0; nteach int := 0; s record; ns bigint; y bigint;
begin
  perform _hs_manage();
  if p_from is null or p_to is null or p_from = p_to then raise exception 'BAD_INPUT: choose an earlier holiday to copy from'; end if;
  select year_id into y from _terms where id = p_to;
  for c in select * from _hs_classes where after_term_id = p_from and is_active loop
    select id into nc from _hs_classes where after_term_id = p_to and lower(name) = lower(c.name);
    if nc is null then insert into _hs_classes (year_id, after_term_id, name, is_free) values (y, p_to, c.name, c.is_free) returning id into nc; nclass := nclass + 1; end if;
    for s in select * from _hs_subjects where class_id = c.id and is_active loop
      select id into ns from _hs_subjects where class_id = nc and lower(name) = lower(s.name);
      if ns is null then insert into _hs_subjects (class_id, name) values (nc, s.name) returning id into ns; nsub := nsub + 1; end if;
      insert into _hs_teaching (class_id, subject_id, teacher_id) select nc, ns, t.teacher_id from _hs_teaching t join _users u on u.id = t.teacher_id and u.is_active where t.subject_id = s.id on conflict do nothing;
      if found then nteach := nteach + 1; end if;
    end loop;
  end loop;
  return jsonb_build_object('classes', nclass, 'subjects', nsub, 'teachers', nteach);
end $$;

-- ───────── 5. the class, finding and enrolling learners ─────────
create or replace function _hs_class(p_class bigint) returns jsonb language plpgsql stable security definer set search_path = public, extensions as $$
declare c record;
begin
  perform _hs_see();
  select * into c from _hs_classes where id = p_class;
  if not found then raise exception 'NOT_FOUND: class not found'; end if;
  if _role() = 'teacher' and not exists (select 1 from _hs_teaching t where t.class_id = p_class and t.teacher_id = _caller_id()) then raise exception 'NOT_ALLOWED: this is not your class'; end if;
  return jsonb_build_object('id', c.id, 'name', c.name, 'is_free', c.is_free, 'is_active', c.is_active, 'year_id', c.year_id, 'after_term_id', c.after_term_id,
    'subjects', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name,
        'teachers', coalesce((select jsonb_agg(jsonb_build_object('id', u.id, 'name', u.name) order by u.name) from _hs_teaching t join _users u on u.id = t.teacher_id where t.subject_id = s.id), '[]'::jsonb)) order by s.name)
        from _hs_subjects s where s.class_id = p_class and s.is_active), '[]'::jsonb),
    'learners', coalesce((select jsonb_agg(jsonb_build_object('id', st.id, 'code', st.student_code, 'name', upper(st.last_name) || ' ' || st.first_name, 'gender', st.gender, 'active', e.is_active,
        'approval', e.approval, 'source', e.source, 'fee_mode', e.fee_mode,
        'home_class', (select _p_class_name(en.class_id, en.year_id) from _enrollments en where en.student_id = st.id and en.year_id = c.year_id order by en.id desc limit 1)) order by e.approval <> 'pending', st.last_name, st.first_name)
        from _hs_enrollments e join _students st on st.id = e.student_id where e.class_id = p_class and e.approval <> 'rejected'), '[]'::jsonb));
end $$;

-- learners of the normal term who can be put in this holiday class (optionally one normal class, or a search)
create or replace function _hs_pool(p_class bigint, p_home bigint default null, p_q text default null) returns jsonb language plpgsql stable security definer set search_path = public, extensions as $$
declare y bigint; q text := '%' || btrim(coalesce(p_q, '')) || '%';
begin
  perform _hs_manage();
  select year_id into y from _hs_classes where id = p_class;
  return coalesce((select jsonb_agg(x) from (select jsonb_build_object('id', st.id, 'code', st.student_code, 'name', upper(st.last_name) || ' ' || st.first_name, 'gender', st.gender,
      'home_class_id', en.class_id, 'home_class', _p_class_name(en.class_id, en.year_id)) x
    from _students st left join lateral (select * from _enrollments e2 where e2.student_id = st.id and e2.year_id = y order by e2.id desc limit 1) en on true
    where st.status = 'Active' and st.deleted_at is null and (p_home is null or en.class_id = p_home)
      and (btrim(coalesce(p_q, '')) = '' or st.first_name || ' ' || st.last_name ilike q or st.last_name || ' ' || st.first_name ilike q or st.student_code ilike q)
      and not exists (select 1 from _hs_enrollments e where e.class_id = p_class and e.student_id = st.id and (e.is_active or e.approval = 'pending'))
    order by en.class_id, st.last_name, st.first_name limit 400) z), '[]'::jsonb);
end $$;

drop function if exists _hs_find(bigint, text);
drop function if exists _hs_enrol(bigint, bigint[]);
-- manual enrolment by an administrator is already a decision: approved at once, with or without the holiday fee
create or replace function _hs_enrol(p_class bigint, p_students bigint[], p_with_fees boolean default true) returns int language plpgsql security definer set search_path = public, extensions as $$
declare n int := 0; s bigint; c record; eid bigint; home bigint;
begin
  perform _hs_manage();
  select hc.*, t.year_id as ty into c from _hs_classes hc join _terms t on t.id = hc.after_term_id where hc.id = p_class and hc.is_active;
  if c.id is null then raise exception 'NOT_FOUND: class not found or closed'; end if;
  foreach s in array coalesce(p_students, '{}') loop
    select class_id into home from _enrollments where student_id = s and year_id = c.ty order by id desc limit 1;
    insert into _hs_enrollments (class_id, student_id, is_active, approval, source, home_class_id, decided_by, decided_at, fee_mode)
      values (p_class, s, true, 'approved', 'manual', home, _caller_id(), now(), case when c.is_free then 'free' when p_with_fees then 'with_fees' else 'register_only' end)
      on conflict (class_id, student_id) do update set is_active = true, approval = 'approved', decided_by = _caller_id(), decided_at = now(), home_class_id = coalesce(_hs_enrollments.home_class_id, excluded.home_class_id),
        fee_mode = excluded.fee_mode where not _hs_enrollments.is_active
      returning id into eid;
    if eid is not null then
      n := n + 1;
      if not c.is_free and p_with_fees then perform _hs_fee_lines(eid, 'active'); end if;
    end if;
    eid := null;
  end loop;
  return n;
end $$;

create or replace function _hs_unenrol(p_class bigint, p_student bigint) returns text language plpgsql security definer set search_path = public, extensions as $$
declare eid bigint;
begin
  perform _hs_manage();
  select id into eid from _hs_enrollments where class_id = p_class and student_id = p_student;
  if eid is not null then
    update _fees set status = 'cancelled', cancel_reason = 'Removed from the holiday class'
      where hs_enrollment_id = eid and status in ('pending', 'active') and not exists (select 1 from _payment_allocations pa where pa.fee_id = _fees.id);
  end if;
  if exists (select 1 from _hs_marks m join _hs_assessments a on a.id = m.assessment_id where a.class_id = p_class and m.student_id = p_student) then
    update _hs_enrollments set is_active = false where class_id = p_class and student_id = p_student; return 'inactive'; end if;
  delete from _hs_enrollments where class_id = p_class and student_id = p_student; return 'removed';
end $$;

-- ───────── 6. automatic registration of Primary 3 to 6, and the approval queue ─────────
create or replace function _hs_auto_enrol(p_after bigint, p_force boolean default false) returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare t record; l record; hc bigint; digit text; made int := 0; added int := 0; fees int := 0; eid bigint; prevc bigint; prevterm bigint;
begin
  perform _hs_manage();
  select * into t from _terms where id = p_after;
  if t.id is null then raise exception 'NOT_FOUND: that term does not exist'; end if;
  if not p_force and t.end_date >= _att_today() then return jsonb_build_object('skipped', 'The term has not ended yet'); end if;
  if not p_force and exists (select 1 from _hs_runs where after_term_id = p_after) then return jsonb_build_object('skipped', 'Already registered'); end if;
  select id into prevterm from _terms where end_date < t.end_date and exists (select 1 from _hs_classes c where c.after_term_id = _terms.id) order by end_date desc limit 1;
  for l in select e.student_id, e.class_id, e.year_id, _p_class_name(e.class_id, e.year_id) cname from _enrollments e join _students s on s.id = e.student_id
            where e.year_id = t.year_id and e.status = 'active' and s.status = 'Active' and s.deleted_at is null
              and _p_class_name(e.class_id, e.year_id) ~* '^\s*primary\s*[3-6]\s*$' order by e.class_id loop
    digit := substring(l.cname from '[3-6]');
    select id into hc from _hs_classes where after_term_id = p_after and name ~* ('(primary|\mp)\s*' || digit || '\s*$') order by id limit 1;
    if hc is null then
      insert into _hs_classes (year_id, after_term_id, name) values (t.year_id, p_after, 'Holiday PRIMARY ' || digit) returning id into hc; made := made + 1;
      select id into prevc from _hs_classes where after_term_id = prevterm and name ~* ('(primary|\mp)\s*' || digit || '\s*$') order by id limit 1;
      if prevc is not null then
        insert into _hs_subjects (class_id, name) select hc, name from _hs_subjects where class_id = prevc and is_active on conflict do nothing;
        insert into _hs_teaching (class_id, subject_id, teacher_id) select hc, ns.id, tt.teacher_id from _hs_teaching tt join _hs_subjects os on os.id = tt.subject_id join _hs_subjects ns on ns.class_id = hc and lower(ns.name) = lower(os.name)
          join _users u on u.id = tt.teacher_id and u.is_active where tt.class_id = prevc on conflict do nothing;
        update _hs_classes set is_free = (select is_free from _hs_classes where id = prevc) where id = hc;
      end if;
    end if;
    eid := null;
    insert into _hs_enrollments (class_id, student_id, is_active, approval, source, home_class_id) values (hc, l.student_id, false, 'pending', 'auto', l.class_id) on conflict (class_id, student_id) do nothing returning id into eid;
    if eid is not null then added := added + 1; fees := fees + _hs_fee_lines(eid, 'pending'); end if;
  end loop;
  insert into _hs_runs (after_term_id, ran_by, added) values (p_after, _caller_id(), added) on conflict (after_term_id) do update set ran_at = now(), ran_by = _caller_id(), added = _hs_runs.added + excluded.added;
  return jsonb_build_object('classes_created', made, 'registered', added, 'fee_lines', fees);
end $$;

create or replace function _hs_queue(p_after bigint default null) returns jsonb language plpgsql stable security definer set search_path = public, extensions as $$
declare a bigint := coalesce(p_after, _hs_cur_after());
begin
  perform _hs_manage();
  return jsonb_build_object('period', _hs_period_info(a),
    'counts', jsonb_build_object('pending', (select count(*) from _hs_enrollments e join _hs_classes c on c.id = e.class_id where c.after_term_id = a and e.approval = 'pending'),
      'approved', (select count(*) from _hs_enrollments e join _hs_classes c on c.id = e.class_id where c.after_term_id = a and e.approval = 'approved' and e.is_active),
      'rejected', (select count(*) from _hs_enrollments e join _hs_classes c on c.id = e.class_id where c.after_term_id = a and e.approval = 'rejected')),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'student_id', st.id, 'code', st.student_code, 'name', upper(st.last_name) || ' ' || st.first_name,
        'home_class', case when e.home_class_id is null then null else _p_class_name(e.home_class_id, c.year_id) end, 'class', c.name, 'is_free', c.is_free, 'source', e.source,
        'fees', coalesce((select jsonb_agg(jsonb_build_object('name', ft.name, 'amount', f.amount) order by ft.sort_order) from _fees f join _fee_types ft on ft.id = f.fee_type_id where f.hs_enrollment_id = e.id and f.status = 'pending'), '[]'::jsonb),
        'total', coalesce((select sum(f.amount) from _fees f where f.hs_enrollment_id = e.id and f.status = 'pending'), 0)) order by c.name, st.last_name, st.first_name)
      from _hs_enrollments e join _hs_classes c on c.id = e.class_id join _students st on st.id = e.student_id where c.after_term_id = a and e.approval = 'pending'), '[]'::jsonb));
end $$;

-- p_action: with_fees (register and charge), register_only (register, no fee) or reject
create or replace function _hs_decide(p_ids bigint[], p_action text) returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare e record; n int := 0;
begin
  perform _hs_manage();
  if p_action not in ('with_fees', 'register_only', 'reject') then raise exception 'BAD_INPUT: choose register with fees, register only, or reject'; end if;
  for e in select en.id, c.is_free from _hs_enrollments en join _hs_classes c on c.id = en.class_id where en.id = any(coalesce(p_ids, '{}')) and en.approval = 'pending' for update of en loop
    if p_action = 'reject' then
      update _hs_enrollments set approval = 'rejected', is_active = false, decided_by = _caller_id(), decided_at = now() where id = e.id;
      update _fees set status = 'cancelled', cancel_reason = 'Holiday registration rejected' where hs_enrollment_id = e.id and status = 'pending';
    elsif p_action = 'register_only' then
      update _hs_enrollments set approval = 'approved', is_active = true, fee_mode = case when e.is_free then 'free' else 'register_only' end, decided_by = _caller_id(), decided_at = now() where id = e.id;
      update _fees set status = 'cancelled', cancel_reason = 'Registered for the holidays without the holiday fee' where hs_enrollment_id = e.id and status = 'pending';
    else
      update _hs_enrollments set approval = 'approved', is_active = true, fee_mode = case when e.is_free or not exists (select 1 from _fees where hs_enrollment_id = e.id and status in ('pending', 'active')) then 'free' else 'with_fees' end,
        decided_by = _caller_id(), decided_at = now() where id = e.id;
      update _fees set status = 'active' where hs_enrollment_id = e.id and status = 'pending';
    end if;
    n := n + 1;
  end loop;
  return jsonb_build_object('decided', n);
end $$;

-- ───────── 7. teacher view, grids and report (per holiday period) ─────────
drop function if exists _hs_mine(bigint);
create or replace function _hs_mine(p_after bigint default null) returns jsonb language plpgsql stable security definer set search_path = public, extensions as $$
declare a bigint := coalesce(p_after, _hs_cur_after());
begin
  perform _hs_see();
  return coalesce((select jsonb_agg(jsonb_build_object('class_id', c.id, 'class', c.name, 'subject_id', s.id, 'subject', s.name,
      'learners', (select count(*) from _hs_enrollments e where e.class_id = c.id and e.is_active),
      'assessments', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'kind', x.kind, 'max', x.max_marks, 'date', x.held_on, 'locked', x.is_locked,
          'entered', (select count(*) from _hs_marks m where m.assessment_id = x.id)) order by x.held_on desc nulls last, x.id desc) from _hs_assessments x where x.subject_id = s.id), '[]'::jsonb)) order by c.name, s.name)
    from _hs_subjects s join _hs_classes c on c.id = s.class_id where c.after_term_id = a and c.is_active and s.is_active
      and (_role() in ('super_admin', 'admin') or exists (select 1 from _hs_teaching t where t.subject_id = s.id and t.teacher_id = _caller_id()))), '[]'::jsonb);
end $$;

-- classes the person may open in the grids (period-scoped)
create or replace function _hs_class_list(p_after bigint default null) returns jsonb language plpgsql stable security definer set search_path = public, extensions as $$
declare a bigint := coalesce(p_after, _hs_cur_after());
begin
  perform _hs_see();
  return jsonb_build_object('period', _hs_period_info(a), 'classes', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'learners', (select count(*) from _hs_enrollments e where e.class_id = c.id and e.is_active)) order by c.name)
    from _hs_classes c where c.after_term_id = a and c.is_active and (_role() <> 'teacher' or exists (select 1 from _hs_teaching t where t.class_id = c.id and t.teacher_id = _caller_id()))), '[]'::jsonb));
end $$;

-- marks database: every assessment of a class by every learner
create or replace function _hs_grid(p_class bigint) returns jsonb language plpgsql stable security definer set search_path = public, extensions as $$
declare c record;
begin
  perform _hs_see();
  select * into c from _hs_classes where id = p_class;
  if not found then raise exception 'NOT_FOUND: class not found'; end if;
  if _role() = 'teacher' and not exists (select 1 from _hs_teaching t where t.class_id = p_class and t.teacher_id = _caller_id()) then raise exception 'NOT_ALLOWED: this is not your class'; end if;
  return jsonb_build_object('class', c.name, 'period', _hs_period_info(c.after_term_id),
    'subjects', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name) order by s.name) from _hs_subjects s where s.class_id = p_class and s.is_active), '[]'::jsonb),
    'assessments', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'subject_id', a.subject_id, 'name', a.name, 'kind', a.kind, 'max', a.max_marks, 'date', a.held_on, 'locked', a.is_locked) order by a.subject_id, a.held_on nulls last, a.id)
        from _hs_assessments a join _hs_subjects s on s.id = a.subject_id and s.is_active where a.class_id = p_class), '[]'::jsonb),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('id', st.id, 'code', st.student_code, 'name', upper(st.last_name) || ' ' || st.first_name,
        'marks', coalesce((select jsonb_object_agg(m.assessment_id::text, case when m.status = 'absent' then to_jsonb('A'::text) else to_jsonb(m.score) end) from _hs_marks m join _hs_assessments a on a.id = m.assessment_id where a.class_id = p_class and m.student_id = st.id), '{}'::jsonb))
        order by st.last_name, st.first_name) from _hs_enrollments e join _students st on st.id = e.student_id where e.class_id = p_class and e.is_active), '[]'::jsonb));
end $$;

-- the class register and report cards: same figures as before, now with the marks behind each percentage
create or replace function _hs_report(p_class bigint) returns jsonb language plpgsql stable security definer set search_path = public, extensions as $$
declare c record; res jsonb;
begin
  perform _hs_see();
  select * into c from _hs_classes where id = p_class;
  if not found then raise exception 'NOT_FOUND: class not found'; end if;
  if _role() = 'teacher' and not exists (select 1 from _hs_teaching t where t.class_id = p_class and t.teacher_id = _caller_id()) then raise exception 'NOT_ALLOWED: this is not your class'; end if;
  with subj as (select s.id, s.name from _hs_subjects s where s.class_id = p_class and s.is_active),
  lrn as (select st.id, st.student_code, upper(st.last_name) || ' ' || st.first_name as name, st.gender from _hs_enrollments e join _students st on st.id = e.student_id where e.class_id = p_class and e.is_active),
  sc as (select m.student_id, a.subject_id, sum(m.score) got, sum(a.max_marks) possible from _hs_marks m join _hs_assessments a on a.id = m.assessment_id
         where a.class_id = p_class and m.status = 'present' group by 1, 2),
  tot as (select student_id, sum(got) got, sum(possible) possible from sc group by 1),
  rk as (select l.id, l.student_code, l.name, l.gender, t.got, t.possible, case when t.possible > 0 then round(100 * t.got / t.possible, 1) end pct,
         case when t.possible > 0 then rank() over (order by round(100 * t.got / t.possible, 1) desc nulls last) end pos from lrn l left join tot t on t.student_id = l.id)
  select jsonb_build_object('class', c.name, 'is_free', c.is_free, 'period', _hs_period_info(c.after_term_id),
    'subjects', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name) order by name) from subj), '[]'::jsonb),
    'size', (select count(*) from lrn), 'ranked', (select count(*) from rk where pct is not null), 'average', (select round(avg(pct), 1) from rk),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'code', r.student_code, 'name', r.name, 'gender', r.gender, 'pct', r.pct, 'pos', r.pos, 'got', r.got, 'possible', r.possible,
        'subjects', coalesce((select jsonb_object_agg(sc.subject_id::text, round(100 * sc.got / nullif(sc.possible, 0), 1)) from sc where sc.student_id = r.id), '{}'::jsonb),
        'detail', coalesce((select jsonb_object_agg(sc.subject_id::text, jsonb_build_object('got', sc.got, 'possible', sc.possible)) from sc where sc.student_id = r.id), '{}'::jsonb)) order by r.pos nulls last, r.name) from rk r), '[]'::jsonb))
  into res;
  return res;
end $$;

grant execute on function _hs_periods(), _hs_options(bigint), _hs_class_save(bigint, bigint, text, boolean), _hs_copy_from(bigint, bigint), _hs_class(bigint), _hs_pool(bigint, bigint, text),
  _hs_enrol(bigint, bigint[], boolean), _hs_unenrol(bigint, bigint), _hs_auto_enrol(bigint, boolean), _hs_queue(bigint), _hs_decide(bigint[], text), _hs_mine(bigint), _hs_class_list(bigint),
  _hs_grid(bigint), _hs_report(bigint), _fee_holiday_flags(), _fee_holiday_set(bigint, boolean) to anon, authenticated;

-- ───────── 8. paying a pending holiday fee approves it ─────────
create or replace function _pay_learner(p_student bigint) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare y bigint := _p_year(null); s _students; v_due numeric; v_paid numeric; res jsonb;
begin
  perform _fin_check();
  select * into s from _students where id = p_student and deleted_at is null;
  if s.id is null then raise exception 'NOT_FOUND: learner not found'; end if;
  select coalesce(sum(amount - waived_amount), 0) into v_due from _fees where student_id = s.id and year_id = y and status = 'active';
  select coalesce(sum(amount), 0) into v_paid from _payments where student_id = s.id and year_id = y and status = 'valid';
  select jsonb_build_object(
    'year', (select jsonb_build_object('id', id, 'name', name) from _years where id = y),
    'student', jsonb_build_object('id', s.id, 'code', s.student_code, 'name', btrim(s.last_name || ' ' || s.first_name),
        'class_name', _p_class_name((select class_id from _enrollments where student_id = s.id and year_id = y), y)),
    'guardian', (select jsonb_build_object('name', btrim(coalesce(gg.first_name, '') || ' ' || coalesce(gg.last_name, '')), 'phone', gg.phone)
                   from _student_guardians sg join _guardians gg on gg.id = sg.guardian_id where sg.student_id = s.id order by sg.is_primary desc, sg.guardian_id limit 1),
    'due', v_due, 'paid', v_paid, 'balance', v_due - v_paid,
    -- money on the account that is not yet attached to a fee; it is applied to the oldest fee when the next payment is recorded
    'credit', greatest(v_paid - (select coalesce(sum(pa.amount), 0) from _payment_allocations pa join _payments pp on pp.id = pa.payment_id and pp.status = 'valid' where pp.student_id = s.id and pp.year_id = y), 0),
    'fees', coalesce((select jsonb_agg(jsonb_build_object('fee_id', fee_id, 'name', fee_name, 'term', term_name, 'due_date', due_date, 'amount', amount - waived, 'paid', paid, 'outstanding', outstanding)) from _pay_open_fees(s.id, y)), '[]'::jsonb),
    'pending_fees', coalesce((select jsonb_agg(jsonb_build_object('fee_id', f.id, 'name', ft.name, 'term', f.notes, 'amount', f.amount - f.waived_amount, 'outstanding', f.amount - f.waived_amount) order by f.id)
                                from _fees f join _fee_types ft on ft.id = f.fee_type_id where f.student_id = s.id and f.year_id = y and f.status = 'pending'), '[]'::jsonb),
    'recent', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'receipt_no', receipt_no, 'paid_on', paid_on, 'amount', amount, 'method', method, 'status', status) order by id desc)
                          from (select * from _payments where student_id = s.id and year_id = y and kind = 'receipt' order by id desc limit 5) r), '[]'::jsonb)
  ) into res;
  return res;
end $$;

create or replace function _pay_record(p_student bigint, p_amount text, p_method text, p_reference text default null,
                                       p_paid_on date default null, p_notes text default null, p_alloc jsonb default null) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare y bigint := _p_year(null); yr _years; amt numeric; ref text := nullif(btrim(coalesce(p_reference, '')), ''); d date := coalesce(p_paid_on, _att_today());
        pid bigint; rno text; prefix text; seq int; a jsonb; fid bigint; fam numeric; chosen numeric := 0; open_amt numeric; me text; dup text; pend bigint[] := '{}';
begin
  perform _fin_check();
  select * into yr from _years where id = y;
  if not yr.is_active then raise exception 'LOCKED: payments are recorded only in the active year'; end if;
  if not exists (select 1 from _students where id = p_student and deleted_at is null) then raise exception 'NOT_FOUND: learner not found'; end if;
  if coalesce(p_amount, '') !~ '^[0-9 ,]+$' then raise exception 'INVALID: the amount must be a whole number of francs'; end if;
  amt := regexp_replace(p_amount, '[ ,]', '', 'g')::numeric;
  if amt <= 0 then raise exception 'INVALID: the amount must be more than 0'; end if;
  if amt > 100000000 then raise exception 'INVALID: that amount looks too large, please check it'; end if;
  if p_method not in ('cash', 'mobile_money', 'bank_transfer') then raise exception 'INVALID: choose Cash, Mobile Money or Bank Transfer'; end if;
  if p_method <> 'cash' and ref is null then raise exception 'INVALID: a reference is needed for Mobile Money and Bank Transfer'; end if;
  if d > _att_today() then raise exception 'INVALID: the payment date cannot be in the future'; end if;
  if yr.start_date is not null and d < yr.start_date then raise exception 'INVALID: the payment date is before the year started'; end if;
  -- the same payment pressed twice within two minutes
  select receipt_no into dup from _payments where student_id = p_student and year_id = y and kind = 'receipt' and status = 'valid' and amount = amt
     and method = p_method and paid_on = d and coalesce(reference, '') = coalesce(ref, '') and created_at > now() - interval '2 minutes' limit 1;
  if dup is not null then raise exception 'DUPLICATE: this looks like the payment just saved (%). Open it in Receipts.', dup; end if;
  -- a reference must not be reused by another payment
  if ref is not null and exists (select 1 from _payments where kind = 'receipt' and status = 'valid' and method = p_method and lower(reference) = lower(ref)) then
    raise exception 'DUPLICATE: the reference % is already used by another payment', ref;
  end if;
  select name into me from _users where id = _caller_id();

  perform pg_advisory_xact_lock(hashtext('receipt_no'));
  prefix := 'RCP-' || to_char(_att_today(), 'YYYYMMDD') || '-';
  select coalesce(max(substring(receipt_no from length(prefix) + 1)::int), 0) + 1 into seq from _payments where receipt_no like prefix || '%';
  rno := prefix || lpad(seq::text, 4, '0');
  insert into _payments (receipt_no, student_id, year_id, amount, kind, method, reference, paid_on, received_by, recorded_by, notes)
    values (rno, p_student, y, amt, 'receipt', p_method, ref, d, me, _caller_id(), nullif(btrim(coalesce(p_notes, '')), '')) returning id into pid;

  -- the accountant's own choice first
  if p_alloc is not null and jsonb_typeof(p_alloc) = 'array' then
    for a in select * from jsonb_array_elements(p_alloc) loop
      fid := (a->>'fee_id')::bigint; fam := coalesce((a->>'amount')::numeric, 0);
      if fam <= 0 then continue; end if;
      select outstanding into open_amt from _pay_open_fees(p_student, y) where fee_id = fid;
      if open_amt is null then
        select f.amount - f.waived_amount into open_amt from _fees f where f.id = fid and f.student_id = p_student and f.year_id = y and f.status = 'pending';
        if open_amt is not null then pend := array_append(pend, fid); end if;
      end if;
      if open_amt is null then raise exception 'INVALID: a chosen fee does not belong to this learner'; end if;
      if fam > open_amt then raise exception 'INVALID: a chosen amount is more than what is still due on that fee'; end if;
      chosen := chosen + fam;
      if chosen > amt then raise exception 'INVALID: the chosen amounts are more than the payment'; end if;
      insert into _payment_allocations (payment_id, fee_id, amount) values (pid, fid, fam);
    end loop;
  end if;
  -- paying a holiday fee that was waiting for approval approves it (and the registration behind it)
  if array_length(pend, 1) is not null then
    update _fees set status = 'active' where id = any(pend) and status = 'pending';
    update _hs_enrollments e set approval = 'approved', is_active = true, fee_mode = 'with_fees', decided_by = _caller_id(), decided_at = now()
      where e.approval = 'pending' and e.id in (select hs_enrollment_id from _fees where id = any(pend));
  end if;
  perform _pay_sweep(p_student, y);
  return jsonb_build_object('payment_id', pid, 'receipt_no', rno);
end $$;

commit;
notify pgrst, 'reload schema';
select 'ok: 044_holiday_mode' as result;
