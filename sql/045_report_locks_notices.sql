-- 045  Confirming report cards locks their marks; a finished term locks all its marks; every important action tells the people it concerns.
--      Also: second sitting opens only once the last term's report cards are confirmed, learners can be added to or taken off it by hand,
--      and a learner can only move to the very next year. Run after 017, 032, 038, 041 and 044. Safe to run twice.
begin;

-- ───────── 1. a finished term is locked (the date decides, nobody has to remember to close it) ─────────
create or replace function _lock_reason(p_year bigint, p_term bigint default null) returns text
language plpgsql stable security definer set search_path = public, extensions as $$
declare y _years; t _terms; v_allow boolean;
begin
  select * into y from _years where id = p_year;
  if p_term is not null then
    select * into t from _terms where id = p_term;
    if t.id is not null and p_year is null then select * into y from _years where id = t.year_id; end if;
  end if;
  if y.id is null then return 'The year could not be found.'; end if;
  if y.is_locked then return y.name || ' is closed.'; end if;
  if not y.is_active then return y.name || ' is not the active year.'; end if;
  if t.id is not null then
    if t.is_locked then return t.name || ' of ' || y.name || ' is locked.'; end if;
    select coalesce((select lower(value) = 'true' from _settings where key = 'allow_edit_completed_terms'), false) into v_allow;
    if t.status = 'upcoming' then return t.name || ' of ' || y.name || ' has not started.'; end if;
    if t.status = 'completed' and not v_allow then return t.name || ' of ' || y.name || ' is completed.'; end if;
    if t.end_date is not null and t.end_date < _att_today() and not v_allow then return t.name || ' of ' || y.name || ' has ended, so its marks are locked.'; end if;
  end if;
  return null;
end $$;

-- ───────── 2. confirmed report cards ─────────
create table if not exists _report_locks (
  id             bigint generated always as identity primary key,
  year_id        bigint not null references _years(id),
  term_id        bigint references _terms(id),                       -- empty for the annual report
  kind           text not null check (kind in ('welcoming', 'midterm', 'endterm', 'annual')),
  class_id       bigint not null references _classes(id),
  locked_by      bigint references _users(id),
  locked_at      timestamptz not null default now(),
  note           text,
  assessment_ids bigint[] not null default '{}',                     -- the assessments THIS confirmation locked, so reopening opens only those
  reopened_by    bigint references _users(id),
  reopened_at    timestamptz,
  reopen_reason  text
);
create unique index if not exists _report_locks_one on _report_locks (year_id, coalesce(term_id, 0), kind, class_id) where reopened_at is null;
alter table _report_locks enable row level security;
revoke all on _report_locks from anon, authenticated;

create or replace function _rl_label(p_kind text) returns text language sql immutable as $$
  select case p_kind when 'welcoming' then 'Welcoming tests' when 'midterm' then 'Mid-term' when 'endterm' then 'End of term' when 'annual' then 'Annual' else p_kind end
$$;

-- the assessments that make up one report card of one class
create or replace function _rl_assessments(p_year bigint, p_term bigint, p_kind text, p_class bigint) returns setof bigint
language sql stable security definer set search_path = public, extensions as $$
  select a.id from _assessments a join _assessment_types ty on ty.id = a.type_id
   where a.year_id = p_year and a.class_id = p_class
     and case p_kind
           when 'welcoming' then a.term_id = p_term and ty.kind = 'welcoming'
           when 'midterm'   then a.term_id = p_term and lower(trim(ty.name)) in ('mid-term', 'midterm', 'mid term')
           when 'endterm'   then a.term_id = p_term and ty.kind <> 'welcoming'
           when 'annual'    then ty.kind <> 'welcoming'
           else false end
$$;

create or replace function _rl_who() returns void language plpgsql stable security definer set search_path = public, extensions as $$
begin
  if _caller_id() is null then raise exception 'NOT_ALLOWED: please sign in again'; end if;
  if _role() not in ('super_admin', 'admin') then raise exception 'NOT_ALLOWED: only administrators confirm report cards'; end if;
end $$;

-- what is confirmed and what is still open, class by class, for one term
create or replace function _rl_status(p_term bigint default null) returns jsonb language plpgsql stable security definer set search_path = public, extensions as $$
declare t _terms; y bigint; last_no int;
begin
  perform _rl_who();
  select * into t from _terms where id = coalesce(p_term, (select id from _terms where status = 'active' order by start_date limit 1), (select id from _terms order by start_date desc limit 1));
  if t.id is null then raise exception 'NOT_FOUND: that term does not exist'; end if;
  y := t.year_id; select max(term_number) into last_no from _terms where year_id = y;
  return jsonb_build_object('term', jsonb_build_object('id', t.id, 'name', t.name, 'number', t.term_number, 'last', t.term_number = last_no, 'ended', t.end_date is not null and t.end_date < _att_today()),
    'year', (select jsonb_build_object('id', id, 'name', name, 'closed', is_locked) from _years where id = y),
    'classes', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', _p_class_name(c.id, y), 'learners', (select count(*) from _reg_roster(y, c.id) r where r.status = 'Active'),
        'kinds', (select jsonb_object_agg(k.kind, jsonb_build_object('n', (select count(*) from _rl_assessments(y, t.id, k.kind, c.id)),
            'lock', (select jsonb_build_object('id', l.id, 'by', coalesce(u.name, '?'), 'at', l.locked_at, 'note', l.note) from _report_locks l left join _users u on u.id = l.locked_by
                      where l.year_id = y and coalesce(l.term_id, 0) = case when k.kind = 'annual' then 0 else t.id end and l.kind = k.kind and l.class_id = c.id and l.reopened_at is null)))
          from (values ('welcoming'), ('midterm'), ('endterm'), ('annual')) k(kind))) order by cy.report_group, c.sort_order, c.id)
      from _class_years cy join _classes c on c.id = cy.class_id where cy.year_id = y), '[]'::jsonb));
end $$;

-- the review shown before anything is locked: how complete the marks are
create or replace function _rl_review(p_term bigint, p_kind text, p_class bigint) returns jsonb language plpgsql stable security definer set search_path = public, extensions as $$
declare t _terms; y bigint; ids bigint[]; v_lock jsonb;
begin
  perform _rl_who();
  select * into t from _terms where id = p_term; if t.id is null then raise exception 'NOT_FOUND: that term does not exist'; end if;
  if p_kind not in ('welcoming', 'midterm', 'endterm', 'annual') then raise exception 'BAD_INPUT: unknown report'; end if;
  y := t.year_id;
  select coalesce(array_agg(x), '{}') into ids from _rl_assessments(y, t.id, p_kind, p_class) x;
  select jsonb_build_object('id', l.id, 'by', coalesce(u.name, '?'), 'at', l.locked_at) into v_lock from _report_locks l left join _users u on u.id = l.locked_by
   where l.year_id = y and coalesce(l.term_id, 0) = case when p_kind = 'annual' then 0 else t.id end and l.kind = p_kind and l.class_id = p_class and l.reopened_at is null;
  return jsonb_build_object('class', _p_class_name(p_class, y), 'term', t.name, 'year', (select name from _years where id = y), 'kind', p_kind, 'label', _rl_label(p_kind), 'lock', v_lock,
    'learners', (select count(*) from _reg_roster(y, p_class) r where r.status = 'Active'),
    'assessments', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'title', a.title, 'subject', s.name, 'term', tt.name, 'max', a.max_score, 'learners', x.n, 'entered', x.e, 'locked', a.is_locked,
          'missing', coalesce((select jsonb_agg(st.last_name || ' ' || st.first_name) from (select l.student_id from _a_learners(a.id) l
                where not exists (select 1 from _marks m where m.assessment_id = a.id and m.student_id = l.student_id and (m.status in ('absent', 'excused') or m.score is not null)) limit 6) q
                join _students st on st.id = q.student_id), '[]'::jsonb)) order by s.name, a.held_on, a.id)
        from _assessments a join _subjects s on s.id = a.subject_id join _terms tt on tt.id = a.term_id
        cross join lateral (select count(*) n, count(*) filter (where exists (select 1 from _marks m where m.assessment_id = a.id and m.student_id = l.student_id and (m.status in ('absent', 'excused') or m.score is not null))) e from _a_learners(a.id) l) x
        where a.id = any (ids)), '[]'::jsonb),
    'needs', case when p_kind <> 'annual' then '[]'::jsonb else coalesce((select jsonb_agg(tt.name order by tt.term_number) from _terms tt where tt.year_id = y
        and exists (select 1 from _assessments a join _assessment_types ty on ty.id = a.type_id where a.term_id = tt.id and a.class_id = p_class and ty.kind <> 'welcoming')
        and not exists (select 1 from _report_locks l where l.year_id = y and l.term_id = tt.id and l.kind = 'endterm' and l.class_id = p_class and l.reopened_at is null)), '[]'::jsonb) end);
end $$;

create or replace function _rl_confirm(p_term bigint, p_kind text, p_class bigint, p_note text default null) returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare t _terms; y bigint; ids bigint[]; v_new bigint[]; v_id bigint; v_need text[];
begin
  perform _rl_who();
  select * into t from _terms where id = p_term; if t.id is null then return _err('That term does not exist.'); end if;
  if p_kind not in ('welcoming', 'midterm', 'endterm', 'annual') then return _err('Unknown report.'); end if;
  y := t.year_id;
  if exists (select 1 from _years where id = y and is_locked) then return _err('This year is closed.'); end if;
  if exists (select 1 from _report_locks l where l.year_id = y and coalesce(l.term_id, 0) = case when p_kind = 'annual' then 0 else t.id end and l.kind = p_kind and l.class_id = p_class and l.reopened_at is null) then
    return _err('This report is already confirmed.'); end if;
  select coalesce(array_agg(x), '{}') into ids from _rl_assessments(y, t.id, p_kind, p_class) x;
  if array_length(ids, 1) is null then return _err('There are no marks for this report yet, so there is nothing to lock.'); end if;
  if p_kind = 'annual' then
    select array_agg(tt.name order by tt.term_number) into v_need from _terms tt where tt.year_id = y
      and exists (select 1 from _assessments a join _assessment_types ty on ty.id = a.type_id where a.term_id = tt.id and a.class_id = p_class and ty.kind <> 'welcoming')
      and not exists (select 1 from _report_locks l where l.year_id = y and l.term_id = tt.id and l.kind = 'endterm' and l.class_id = p_class and l.reopened_at is null);
    if v_need is not null then return _err('Confirm the End of term report of ' || array_to_string(v_need, ', ') || ' first.'); end if;
  end if;
  select coalesce(array_agg(a.id), '{}') into v_new from _assessments a where a.id = any (ids) and not a.is_locked;
  perform set_config('elf.apply_edit', 'on', true);
  update _assessments set is_locked = true, locked_by = _caller_id() where id = any (v_new);
  perform set_config('elf.apply_edit', 'off', true);
  insert into _report_locks (year_id, term_id, kind, class_id, locked_by, note, assessment_ids)
    values (y, case when p_kind = 'annual' then null else t.id end, p_kind, p_class, _caller_id(), nullif(trim(coalesce(p_note, '')), ''), v_new) returning id into v_id;
  insert into _audit_log (user_id, role, action, entity, entity_id, detail)
    values (_caller_id(), _role(), 'report_locked', '_report_locks', v_id::text, jsonb_build_object('year', y, 'class', p_class, 'class_name', _p_class_name(p_class, y), 'kind', p_kind, 'label', _rl_label(p_kind), 'term_name', t.name, 'n', array_length(ids, 1), 'note', p_note));
  return jsonb_build_object('ok', true, 'id', v_id, 'locked', array_length(ids, 1));
end $$;

create or replace function _rl_reopen(p_id bigint, p_reason text) returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare l _report_locks; v_cls text;
begin
  if not _is_super() or _role() <> 'super_admin' then return _err('Only the super administrator can reopen a confirmed report.'); end if;
  if length(trim(coalesce(p_reason, ''))) < 5 then return _err('Write why it is being reopened (at least 5 characters).'); end if;
  select * into l from _report_locks where id = p_id for update;
  if l.id is null or l.reopened_at is not null then return _err('This confirmation is already reopened.'); end if;
  perform set_config('elf.apply_edit', 'on', true);
  update _assessments set is_locked = false, locked_by = null where id = any (l.assessment_ids);
  perform set_config('elf.apply_edit', 'off', true);
  update _report_locks set reopened_by = _caller_id(), reopened_at = now(), reopen_reason = trim(p_reason) where id = p_id;
  insert into _audit_log (user_id, role, action, entity, entity_id, detail)
    values (_caller_id(), _role(), 'report_reopened', '_report_locks', p_id::text, jsonb_build_object('year', l.year_id, 'class', l.class_id, 'class_name', _p_class_name(l.class_id, l.year_id), 'kind', l.kind, 'label', _rl_label(l.kind),
      'term_name', (select name from _terms where id = l.term_id), 'reason', trim(p_reason)));
  return jsonb_build_object('ok', true);
end $$;

-- nobody can add an assessment to a report that was confirmed
create or replace function _guard_report_lock() returns trigger language plpgsql security definer set search_path = public, extensions as $$
declare ty _assessment_types;
begin
  if coalesce(current_setting('elf.apply_edit', true), 'off') = 'on' then return new; end if;
  select * into ty from _assessment_types where id = new.type_id;
  if exists (select 1 from _report_locks l where l.reopened_at is null and l.year_id = new.year_id and l.class_id = new.class_id
        and ((l.kind = 'welcoming' and l.term_id = new.term_id and ty.kind = 'welcoming')
          or (l.kind = 'midterm' and l.term_id = new.term_id and lower(trim(ty.name)) in ('mid-term', 'midterm', 'mid term'))
          or (l.kind = 'endterm' and l.term_id = new.term_id and ty.kind <> 'welcoming')
          or (l.kind = 'annual' and ty.kind <> 'welcoming'))) then
    raise exception 'LOCKED: the report cards that use this assessment were confirmed. Ask for the change through Approvals.';
  end if;
  return new;
end $$;
drop trigger if exists _assessments_report_lock on _assessments;
create trigger _assessments_report_lock before insert on _assessments for each row execute function _guard_report_lock();

-- ───────── 3. telling the right people ─────────
-- teachers of the class (or of one subject), the class teacher and the administrators, never the person who did it
create or replace function _notify_staff(p_class bigint, p_year bigint, p_title text, p_body text, p_link text default null, p_kind text default 'info', p_subject bigint default null, p_exclude bigint default null) returns int
language plpgsql volatile security definer set search_path = public, extensions as $$
declare u record; n int := 0;
begin
  for u in select distinct x.id from (
      select t.teacher_id as id from _teaching t where p_class is not null and t.class_id = p_class and (p_year is null or t.year_id = p_year) and (p_subject is null or t.subject_id = p_subject)
      union select cy.teacher_id from _class_years cy where p_class is not null and cy.class_id = p_class and (p_year is null or cy.year_id = p_year)
      union select us.id from _users us where us.role in ('admin', 'super_admin')) x
    where x.id is not null and x.id is distinct from _caller_id() and x.id is distinct from p_exclude loop
    perform _notify(u.id, p_title, p_body, p_link, p_kind); n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function _notify_staff(bigint, bigint, text, text, text, text, bigint, bigint) from public, anon, authenticated;

create or replace function _changes_text(p jsonb) returns text language sql immutable as $$
  select coalesce(string_agg(case when k = 'score' then 'mark' else replace(k, '_', ' ') end || ' changed from ' || regexp_replace(coalesce(nullif(v #>> '{from}', ''), 'empty'), '\.0+$', '') || ' to ' || regexp_replace(coalesce(nullif(v #>> '{to}', ''), 'empty'), '\.0+$', ''), '; '), '')
    from jsonb_each(coalesce(p, '{}'::jsonb)) e(k, v)
$$;

create or replace function _edit_request_notice() returns trigger language plpgsql security definer set search_path = public, extensions as $$
declare u record; who text;
begin
  if tg_op = 'INSERT' then
    select name into who from _users where id = new.requested_by;
    for u in select id from _users us where us.is_active and (us.role = 'super_admin' or exists (select 1 from _user_roles r where r.user_id = us.id and r.role = 'super_admin')) loop
      perform _notify(u.id, 'Approval needed', coalesce(who, 'Someone') || ' asks to change: ' || new.target_label || ' (' || _changes_text(new.changes) || ')', '#/approvals', 'approval');
    end loop;
  elsif tg_op = 'UPDATE' and old.status = 'pending' and new.status in ('approved', 'rejected') then
    perform _notify(new.requested_by,
      case new.status when 'approved' then 'Your change was approved' else 'Your change was refused' end,
      new.target_label || case when new.status = 'approved' then ': ' || _changes_text(new.changes) else '' end
        || case when new.status = 'rejected' and coalesce(new.decision_note, '') <> '' then '. Reason: ' || new.decision_note else '' end,
      '#/approvals', 'approval');
  end if;
  return null;
end $$;

create or replace function _audit_notify() returns trigger language plpgsql security definer set search_path = public, extensions as $$
declare d jsonb := coalesce(new.detail, '{}'::jsonb); who text; cls bigint; yr bigint; subj bigint; ttl text; sn text; ln text; f text; tt text; cn text; rq record;
  fmt text;
begin
  select coalesce(name, 'Someone') into who from _users where id = new.user_id; who := coalesce(who, 'The system');
  if new.action = 'report_locked' then
    perform _notify_staff((d ->> 'class')::bigint, (d ->> 'year')::bigint, 'Marks locked', who || ' confirmed the ' || (d ->> 'label') || ' report cards of ' || (d ->> 'class_name') || ' (' || (d ->> 'term_name') || ') and locked '
      || (d ->> 'n') || ' assessment' || case when (d ->> 'n') = '1' then '' else 's' end || '. A change now needs a request that the super administrator approves.', '#/marks-database', 'lock');
  elsif new.action = 'report_reopened' then
    perform _notify_staff((d ->> 'class')::bigint, (d ->> 'year')::bigint, 'Marks reopened', who || ' reopened the ' || (d ->> 'label') || ' report cards of ' || (d ->> 'class_name') || '. Reason: ' || coalesce(d ->> 'reason', ''), '#/marks-database', 'lock');
  elsif new.action in ('mark_corrected', 'edit_approved') and new.entity = '_marks' then
    select a.class_id, a.year_id, a.subject_id, a.title into cls, yr, subj, ttl from _assessments a where a.id = split_part(new.entity_id, ':', 1)::bigint;
    select last_name || ' ' || first_name into ln from _students where id = split_part(new.entity_id, ':', 2)::bigint;
    select name into sn from _subjects where id = subj;
    if new.action = 'mark_corrected' then
      f := regexp_replace(coalesce((d #>> '{from,score}'), d #>> '{from,status}', 'empty'), '\.0+$', ''); tt := regexp_replace(coalesce((d #>> '{to,score}'), d #>> '{to,status}', 'empty'), '\.0+$', '');
      perform _notify_staff(cls, yr, 'Mark corrected', who || ' corrected ' || coalesce(ln, 'a learner') || ' in ' || ttl || ' (' || coalesce(sn, '') || ', ' || _p_class_name(cls, yr) || '): ' || f || ' to ' || tt || '.', '#/marks-database', 'mark', subj);
    else
      select requested_by into rq from _edit_requests where id = (d ->> 'request')::bigint;
      perform _notify_staff(cls, yr, 'Mark changed', who || ' approved a change to ' || coalesce(ln, 'a learner') || ' in ' || ttl || ' (' || coalesce(sn, '') || ', ' || _p_class_name(cls, yr) || '): ' || _changes_text(d -> 'changes') || '.', '#/marks-database', 'mark', subj, rq.requested_by);
    end if;
  elsif new.action = 'student_registered' then
    perform _notify_staff((d ->> 'class')::bigint, (d ->> 'year')::bigint, 'New learner', coalesce(d ->> 'name', 'A learner') || ' is registered in ' || coalesce(d ->> 'class_name', 'a class') || ' with student code ' || coalesce(d ->> 'code', '') || '.', '#/students', 'student');
  end if;
  return null;
end $$;
revoke all on function _audit_notify() from public, anon, authenticated;
drop trigger if exists _audit_log_notify on _audit_log;
create trigger _audit_log_notify after insert on _audit_log for each row
  when (new.action in ('report_locked', 'report_reopened', 'mark_corrected', 'edit_approved', 'student_registered')) execute function _audit_notify();

-- a brand-new learner joining a class of the active year is announced (not promotions or imports of old data)
create or replace function _enrol_notice() returns trigger language plpgsql security definer set search_path = public, extensions as $$
declare s _students;
begin
  if coalesce(current_setting('elf.bulk', true), 'off') = 'on' then return null; end if;
  select * into s from _students where id = new.student_id;
  if s.id is not null and s.created_at > now() - interval '12 hours' and exists (select 1 from _years where id = new.year_id and is_active) then
    insert into _audit_log (user_id, role, action, entity, entity_id, detail)
      values (_caller_id(), _role(), 'student_registered', '_students', s.id::text,
        jsonb_build_object('year', new.year_id, 'class', new.class_id, 'class_name', _p_class_name(new.class_id, new.year_id), 'code', s.student_code, 'name', upper(s.last_name) || ' ' || s.first_name));
  end if;
  return null;
end $$;
drop trigger if exists _enrollments_notice on _enrollments;
create trigger _enrollments_notice after insert on _enrollments for each row execute function _enrol_notice();

-- ───────── 4. second sitting ─────────
alter table _second_sittings add column if not exists is_manual boolean not null default false;
insert into _settings (key, value, is_public) values ('require_report_lock', 'true', false) on conflict (key) do nothing;

-- the sitting opens for a class once the last term has marks AND its End of term report cards are confirmed (closed years and the switch in settings are exempt)
create or replace function _promo_ready(p_year bigint, p_class bigint) returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select exists (select 1 from _marks m join _assessments a on a.id = m.assessment_id
                  where a.year_id = p_year and a.class_id = p_class and m.status = 'present' and m.score is not null
                    and a.term_id = (select id from _terms where year_id = p_year order by term_number desc limit 1))
     and (coalesce((select lower(value) = 'false' from _settings where key = 'require_report_lock'), false)
          or exists (select 1 from _years where id = p_year and is_locked)
          or exists (select 1 from _report_locks l where l.year_id = p_year and l.class_id = p_class and l.kind = 'endterm' and l.reopened_at is null
                      and l.term_id = (select id from _terms where year_id = p_year order by term_number desc limit 1)))
$$;

-- ───────── 4a. promotion functions recreated explicitly (no fragile pg_get_functiondef patching) ─────────

-- _promo_sync: same as 044, but by-hand registrations survive the automatic clean-up
-- (it now returns nothing, so the old version that returned a number is dropped first; every caller uses PERFORM)
drop function if exists _promo_sync(bigint, bigint);
create or replace function _promo_sync(p_year bigint, p_class bigint) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare rl _promotion_rules; r record; v_annual numeric; v_pass numeric;
begin
  select * into rl from _promotion_rules where year_id = p_year and class_id = p_class;
  if rl.class_id is null then return; end if;
  if not _promo_ready(p_year, p_class) then return; end if;
  -- remove automatic entries for learners who are no longer below the pass mark
  delete from _second_sittings s
   where s.year_id = p_year and s.class_id = p_class and not s.is_manual
     and not exists (select 1 from _second_sitting_marks m where m.sitting_id = s.id)
     and coalesce((select a.pct from _promo_annual(p_year, p_class) a where a.student_id = s.student_id), 0) >= rl.pass_pct;
  -- add learners below the pass mark who have no sitting yet
  for r in select a.student_id, a.pct from _promo_annual(p_year, p_class) a
            where a.pct < rl.pass_pct
              and exists (select 1 from _reg_roster(p_year, p_class) ro where ro.student_id = a.student_id and ro.status = 'Active')
              and not exists (select 1 from _second_sittings s where s.year_id = p_year and s.student_id = a.student_id) loop
    insert into _second_sittings (year_id, class_id, student_id, annual_pct, is_manual)
      values (p_year, p_class, r.student_id, r.pct, false)
      on conflict (year_id, student_id) do nothing;
  end loop;
end $$;

revoke all on function _promo_sync(bigint, bigint) from public, anon, authenticated;

-- _promo_apply: same as 041/044, plus "learners move to the very next year only"
create or replace function _promo_apply(p_year bigint, p_class bigint, p_to_year bigint) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare y bigint := _p_year(p_year); v_start date; v_to_start date; v_next bigint;
        rl _promotion_rules; l record; v_enr bigint; v_oldenr bigint; v_old text;
        v_cname text; v_yname text; v_pro int := 0; v_rep int := 0; v_grad int := 0; v_skip int := 0;
        v_ids bigint[] := '{}'; v_from bigint[] := '{}'; v_g jsonb := '[]'::jsonb; v_bid bigint; v_missing text[] := '{}';
begin
  perform _promo_check(true);
  select start_date into v_start from _years where id = y;
  select start_date into v_to_start from _years where id = p_to_year;
  if v_to_start is null or v_to_start <= v_start then
    raise exception 'BAD_INPUT: choose a year that comes after %', (select name from _years where id = y);
  end if;
  -- a learner moves to the very next year only: never two years in one go
  select id into v_next from _years where start_date > v_start order by start_date limit 1;
  if v_next is distinct from p_to_year then
    raise exception 'BAD_INPUT: learners move to the very next year only';
  end if;
  perform _promo_sync(y, p_class);
  select * into rl from _promotion_rules where year_id = y and class_id = p_class;
  if rl.class_id is null then raise exception 'NOT_FOUND: this class has no rules'; end if;
  v_cname := _p_class_name(p_class, y); v_yname := (select name from _years where id = y);
  if not exists (select 1 from _class_years where class_id = p_class and year_id = p_to_year)
     and exists (select 1 from _promo_learners(y, p_class) where decision = 'repeat' and not applied) then
    v_missing := v_missing || v_cname;
  end if;
  if not rl.is_final and not exists (select 1 from _class_years where class_id = rl.next_class_id and year_id = p_to_year)
     and exists (select 1 from _promo_learners(y, p_class) where decision in ('promote', 'promote_resit') and not applied) then
    v_missing := v_missing || (select name from _classes where id = rl.next_class_id);
  end if;
  if array_length(v_missing, 1) > 0 then
    raise exception 'NOT_READY: add % to % in Years & terms first', array_to_string(v_missing, ' and '), (select name from _years where id = p_to_year);
  end if;
  perform set_config('elf.apply_edit', 'on', true);
  for l in select * from _promo_learners(y, p_class) loop
    if l.applied then continue; end if;
    if l.decision not in ('promote', 'promote_resit', 'repeat') then v_skip := v_skip + 1; continue; end if;
    select id into v_oldenr from _enrollments where student_id = l.student_id and year_id = y order by id desc limit 1;
    if l.decision = 'repeat' then
      insert into _enrollments (student_id, year_id, class_id, status, notes)
        values (l.student_id, p_to_year, p_class, 'active', 'Repeating ' || v_cname || ' (' || v_yname || ')') returning id into v_enr;
      v_ids := v_ids || v_enr; v_rep := v_rep + 1;
    elsif rl.is_final then
      select notes into v_old from _students where id = l.student_id;
      update _students set status = 'Inactive', notes = trim(both E'\n' from coalesce(notes, '') || E'\nGraduated from ' || v_cname || ' (' || v_yname || ')') where id = l.student_id;
      v_g := v_g || jsonb_build_object('id', l.student_id, 'notes', v_old);
      if v_oldenr is not null then update _enrollments set status = 'promoted' where id = v_oldenr; v_from := v_from || v_oldenr; end if;
      v_grad := v_grad + 1;
    else
      insert into _enrollments (student_id, year_id, class_id, status, notes)
        values (l.student_id, p_to_year, rl.next_class_id, 'active', 'Promoted from ' || v_cname || ' (' || v_yname || ')') returning id into v_enr;
      v_ids := v_ids || v_enr; v_pro := v_pro + 1;
      if v_oldenr is not null then update _enrollments set status = 'promoted' where id = v_oldenr; v_from := v_from || v_oldenr; end if;
    end if;
  end loop;
  if v_pro + v_rep + v_grad = 0 then raise exception 'NOTHING: no learner of % is ready to move yet', v_cname; end if;
  insert into _promotion_batches (from_year_id, to_year_id, class_id, performed_by, promoted, repeated, graduated, skipped, details)
  values (y, p_to_year, p_class, _caller_id(), v_pro, v_rep, v_grad, v_skip,
          jsonb_build_object('enrollments', to_jsonb(v_ids), 'from_enrollments', to_jsonb(v_from), 'graduated', v_g, 'class', v_cname))
  returning id into v_bid;
  return jsonb_build_object('ok', true, 'batch', v_bid, 'promoted', v_pro, 'repeated', v_rep, 'graduated', v_grad, 'skipped', v_skip);
end $$;

create or replace function _ss_status(p_year bigint default null) returns jsonb language plpgsql stable security definer set search_path = public, extensions as $$
declare y bigint := coalesce(p_year, (select id from _years where is_active limit 1));
begin
  if _caller_id() is null then return jsonb_build_object('active', false); end if;
  return jsonb_build_object('year', y, 'active', exists (select 1 from _second_sittings where year_id = y),
    'learners', (select count(*) from _second_sittings where year_id = y), 'waiting', (select count(*) from _second_sittings s where s.year_id = y and not exists (select 1 from _second_sitting_marks m where m.sitting_id = s.id)));
end $$;

-- enrolments of every class the person may see
create or replace function _ss_enrolments(p_year bigint default null) returns jsonb language plpgsql volatile security definer set search_path = public, extensions as $$
declare y bigint := _p_year(p_year); r record; out jsonb := '[]'::jsonb; rl _promotion_rules;
begin
  if _role() not in ('super_admin', 'admin', 'teacher') then raise exception 'NOT_ALLOWED: this page is for teachers and administrators'; end if;
  for r in select cy.class_id from _class_years cy join _classes c on c.id = cy.class_id where cy.year_id = y order by c.sort_order, c.id loop
    begin
      perform _ss_access(y, r.class_id); perform _promo_sync(y, r.class_id);
      select * into rl from _promotion_rules where year_id = y and class_id = r.class_id;
      out := out || jsonb_build_object('id', r.class_id, 'name', _p_class_name(r.class_id, y), 'pass_pct', rl.pass_pct, 'resit_pass_pct', rl.resit_pass_pct, 'ready', _promo_ready(y, r.class_id),
        'learners', coalesce((select jsonb_agg(jsonb_build_object('sitting_id', s.sitting_id, 'student_id', s.student_id, 'code', ro.code, 'name', ro.name, 'annual_pct', s.annual_pct, 'manual', ss.is_manual,
              'n_core', s.n_core, 'n_entered', s.n_entered, 'avg', s.avg_pct, 'result', s.result) order by ro.name)
            from _ss_state(y, r.class_id) s join _second_sittings ss on ss.id = s.sitting_id join _reg_roster(y, r.class_id) ro on ro.student_id = s.student_id), '[]'::jsonb));
    exception when others then null; end;
  end loop;
  return jsonb_build_object('year', jsonb_build_object('id', y, 'name', (select name from _years where id = y)), 'can_manage', _role() in ('super_admin', 'admin'), 'classes', out);
end $$;

create or replace function _ss_pool(p_year bigint, p_class bigint) returns jsonb language plpgsql stable security definer set search_path = public, extensions as $$
begin
  if _role() not in ('super_admin', 'admin') then raise exception 'NOT_ALLOWED: only administrators change who sits'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', r.student_id, 'code', r.code, 'name', r.name) order by r.name) from _reg_roster(p_year, p_class) r
    where r.status = 'Active' and not exists (select 1 from _second_sittings s where s.year_id = p_year and s.student_id = r.student_id)), '[]'::jsonb);
end $$;

create or replace function _ss_enrol(p_year bigint, p_class bigint, p_student bigint, p_reason text) returns jsonb language plpgsql volatile security definer set search_path = public, extensions as $$
declare v_id bigint; nm text;
begin
  if _role() not in ('super_admin', 'admin') then return _err('Only administrators change who sits.'); end if;
  if length(trim(coalesce(p_reason, ''))) < 5 then return _err('Write why this learner sits (at least 5 characters).'); end if;
  if not exists (select 1 from _reg_roster(p_year, p_class) r where r.student_id = p_student and r.status = 'Active') then return _err('This learner is not in this class.'); end if;
  if exists (select 1 from _enrollments e join _years t on t.id = e.year_id where e.student_id = p_student and t.start_date > (select start_date from _years where id = p_year)) then return _err('This learner has already moved to the next year.'); end if;
  insert into _second_sittings (year_id, class_id, student_id, annual_pct, is_manual) values (p_year, p_class, p_student, (select a.pct from _promo_annual(p_year, p_class) a where a.student_id = p_student), true)
    on conflict (year_id, student_id) do nothing returning id into v_id;
  if v_id is null then return _err('This learner already sits the second sitting.'); end if;
  select upper(last_name) || ' ' || first_name into nm from _students where id = p_student;
  insert into _audit_log (user_id, role, action, entity, entity_id, detail) values (_caller_id(), _role(), 'second_sitting_added', '_second_sittings', v_id::text, jsonb_build_object('student', p_student, 'name', nm, 'reason', trim(p_reason)));
  perform _notify_staff(p_class, p_year, 'Second sitting', coalesce(nm, 'A learner') || ' was added to the second sitting of ' || _p_class_name(p_class, p_year) || '. Reason: ' || trim(p_reason), '#/second-sitting', 'sitting');
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

create or replace function _ss_unenrol(p_sitting bigint, p_reason text) returns jsonb language plpgsql volatile security definer set search_path = public, extensions as $$
declare s _second_sittings; nm text;
begin
  if _role() not in ('super_admin', 'admin') then return _err('Only administrators change who sits.'); end if;
  if length(trim(coalesce(p_reason, ''))) < 5 then return _err('Write why this learner does not sit (at least 5 characters).'); end if;
  select * into s from _second_sittings where id = p_sitting; if s.id is null then return _err('Not found.'); end if;
  if exists (select 1 from _second_sitting_marks where sitting_id = p_sitting) then return _err('Marks were already entered for this learner.'); end if;
  if exists (select 1 from _enrollments e join _years t on t.id = e.year_id where e.student_id = s.student_id and t.start_date > (select start_date from _years where id = s.year_id)) then return _err('This learner has already moved to the next year.'); end if;
  if not s.is_manual and s.annual_pct < (select pass_pct from _promotion_rules where year_id = s.year_id and class_id = s.class_id) then
    return _err('This learner is below the promotion mark, so the system registers them again. Use a promotion decision on the Promotion page instead.'); end if;
  select upper(last_name) || ' ' || first_name into nm from _students where id = s.student_id;
  delete from _second_sittings where id = p_sitting;
  insert into _audit_log (user_id, role, action, entity, entity_id, detail) values (_caller_id(), _role(), 'second_sitting_removed', '_second_sittings', p_sitting::text, jsonb_build_object('student', s.student_id, 'name', nm, 'reason', trim(p_reason)));
  return jsonb_build_object('ok', true);
end $$;

-- ───────── 4b. holiday report cards are confirmed the same way (holiday classes live in their own tables) ─────────
create or replace function _hs_lock_state(p_class bigint) returns jsonb language plpgsql stable security definer set search_path = public, extensions as $$
begin
  if _role() not in ('super_admin', 'admin', 'teacher') then raise exception 'NOT_ALLOWED: not available'; end if;
  return (select jsonb_build_object('class', c.name, 'total', count(a.id), 'locked', count(a.id) filter (where a.is_locked), 'can_confirm', _role() in ('super_admin', 'admin'), 'can_reopen', _role() = 'super_admin')
            from _hs_classes c left join _hs_assessments a on a.class_id = c.id
                                and exists (select 1 from _hs_subjects s where s.id = a.subject_id and s.class_id = c.id) where c.id = p_class group by c.id, c.name);
end $$;

create or replace function _hs_confirm(p_class bigint, p_note text default null) returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare c _hs_classes; n int; who text; u record;
begin
  if _role() not in ('super_admin', 'admin') then return _err('Only administrators confirm report cards.'); end if;
  select * into c from _hs_classes where id = p_class; if c.id is null then return _err('This holiday class does not exist.'); end if;
  update _hs_assessments set is_locked = true where class_id = p_class and not is_locked; get diagnostics n = row_count;
  if n = 0 then return _err(case when exists (select 1 from _hs_assessments where class_id = p_class) then 'These holiday report cards are already confirmed.' else 'There are no holiday marks to lock yet.' end); end if;
  select name into who from _users where id = _caller_id();
  insert into _audit_log (user_id, role, action, entity, entity_id, detail) values (_caller_id(), _role(), 'holiday_locked', '_hs_classes', p_class::text, jsonb_build_object('class_name', c.name, 'n', n, 'note', p_note));
  for u in select distinct x.id from (select t.teacher_id as id from _hs_teaching t join _hs_subjects s on s.id = t.subject_id where s.class_id = p_class union select us.id from _users us where us.role in ('admin', 'super_admin')) x
            where x.id is not null and x.id is distinct from _caller_id() loop
    perform _notify(u.id, 'Marks locked', coalesce(who, 'Someone') || ' confirmed the holiday report cards of ' || c.name || ' and locked ' || n || ' assessment' || case when n = 1 then '' else 's' end || '.', '#/holidays-database', 'lock');
  end loop;
  return jsonb_build_object('ok', true, 'locked', n);
end $$;

create or replace function _hs_reopen(p_class bigint, p_reason text) returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare n int; nm text;
begin
  if _role() <> 'super_admin' then return _err('Only the super administrator can reopen confirmed marks.'); end if;
  if length(trim(coalesce(p_reason, ''))) < 5 then return _err('Write why it is being reopened (at least 5 characters).'); end if;
  update _hs_assessments set is_locked = false where class_id = p_class and is_locked; get diagnostics n = row_count;
  select name into nm from _hs_classes where id = p_class;
  insert into _audit_log (user_id, role, action, entity, entity_id, detail) values (_caller_id(), _role(), 'holiday_reopened', '_hs_classes', p_class::text, jsonb_build_object('class_name', nm, 'n', n, 'reason', trim(p_reason)));
  return jsonb_build_object('ok', true, 'reopened', n);
end $$;

-- ───────── 5. what the system does by itself when someone signs in ─────────
create or replace function _housekeeping() returns jsonb language plpgsql volatile security definer set search_path = public, extensions as $$
declare t record; c record; r jsonb := '{}'::jsonb; a bigint; y bigint; reg jsonb; b int; af int; v_notes int := 0;
begin
  if _caller_id() is null then return r; end if;
  -- a term that has ended: everyone is told once that its marks are locked
  for t in select tt.id, tt.name, yy.name as yname from _terms tt join _years yy on yy.id = tt.year_id
            where tt.end_date is not null and tt.end_date < _att_today() and tt.end_date > _att_today() - 120
              and not exists (select 1 from _settings s where s.key = 'term_end_notice_' || tt.id) loop
    insert into _settings (key, value, is_public) values ('term_end_notice_' || t.id, now()::text, false) on conflict (key) do nothing;
    if found then
      insert into _notifications (user_id, kind, title, body, link)
        select u.id, 'lock', t.name || ' has ended', 'All marks of ' || t.name || ' (' || t.yname || ') are now locked. A change needs a request that the super administrator approves.', '#/marks-database'
          from _users u where u.is_active and u.role in ('super_admin', 'admin', 'teacher');
      insert into _audit_log (user_id, role, action, entity, entity_id, detail) values (null, 'system', 'term_locked', '_terms', t.id::text, jsonb_build_object('term', t.name, 'year', t.yname));
      v_notes := v_notes + 1;
    end if;
  end loop;
  r := r || jsonb_build_object('term_notices', v_notes);
  if _role() in ('super_admin', 'admin') then
    -- the holidays after a finished term: Primary 3 to 6 are put on the waiting list once
    a := _hs_cur_after();
    if a is not null and exists (select 1 from _terms where id = a and end_date < _att_today()) and not exists (select 1 from _hs_runs where after_term_id = a) then
      begin reg := _hs_auto_enrol(a, false); exception when others then reg := null; end;
      if reg is not null and coalesce((reg ->> 'registered')::int, 0) > 0 then
        perform _notify_staff(null, null, 'Holiday approvals', (reg ->> 'registered') || ' learners are waiting for approval for ' || (_hs_period_info(a) ->> 'name') || '.', '#/holidays-approvals', 'holiday');
      end if;
      r := r || jsonb_build_object('holiday', reg);
    end if;
    -- second sitting: learners below the promotion mark are registered by themselves once the class's End of term report cards are confirmed
    y := (select id from _years where is_active limit 1);
    if y is not null then
      for c in select cy.class_id from _class_years cy where cy.year_id = y loop
        select count(*) into b from _second_sittings where year_id = y and class_id = c.class_id;
        perform _promo_sync(y, c.class_id);
        select count(*) into af from _second_sittings where year_id = y and class_id = c.class_id;
        if af > b then
          perform _notify_staff(c.class_id, y, 'Second sitting', (af - b) || ' learner' || case when af - b = 1 then ' is' else 's are' end || ' registered for the second sitting of ' || _p_class_name(c.class_id, y) || '.', '#/second-sitting-enrolments', 'sitting');
          insert into _audit_log (user_id, role, action, entity, entity_id, detail) values (_caller_id(), _role(), 'second_sitting_opened', '_classes', c.class_id::text, jsonb_build_object('class', _p_class_name(c.class_id, y), 'added', af - b));
          r := r || jsonb_build_object('sitting_' || c.class_id, af - b);
        end if;
      end loop;
    end if;
  end if;
  return r;
end $$;

grant execute on function _rl_status(bigint), _rl_review(bigint, text, bigint), _rl_confirm(bigint, text, bigint, text), _rl_reopen(bigint, text), _ss_status(bigint), _ss_enrolments(bigint), _ss_pool(bigint, bigint),
  _ss_enrol(bigint, bigint, bigint, text), _ss_unenrol(bigint, text), _housekeeping(), _lock_reason(bigint, bigint),
  _hs_lock_state(bigint), _hs_confirm(bigint, text), _hs_reopen(bigint, text) to anon, authenticated;
revoke all on function _rl_assessments(bigint, bigint, text, bigint), _rl_who(), _guard_report_lock(), _enrol_notice() from public, anon, authenticated;

commit;
notify pgrst, 'reload schema';
select 'ok: 045_report_locks_notices' as result;