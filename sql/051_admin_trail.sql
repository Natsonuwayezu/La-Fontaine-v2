-- 051  Every change made by the super administrator leaves a record in Approvals (as "auto-approved"), notifies the people it concerns,
--      and can be reversed. Safe to run more than once. Run after 050.
--   * a mark corrected on a locked assessment, a mark changed in Marks entry, and any row of the editable tables changed directly
--   * Approvals > Decided shows these with the label "Done directly" and a Reverse button
--   * Reverse puts the old value back (only if the value is still the one that was written) and keeps the history
begin;

alter table _edit_requests add column if not exists auto boolean not null default false;
alter table _edit_requests add column if not exists reversed_at timestamptz;
alter table _edit_requests add column if not exists reversed_by bigint references _users(id);
alter table _edit_requests add column if not exists reverse_note text;
do $do$
declare c text;
begin
  select conname into c from pg_constraint where conrelid = '_edit_requests'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%withdrawn%';
  if c is not null then execute format('alter table _edit_requests drop constraint %I', c); end if;
  alter table _edit_requests add constraint _edit_requests_status_check check (status in ('pending','approved','rejected','withdrawn','stale','reversed'));
end $do$;

-- one auto-approved record: who did it, what changed (old and new), why
create or replace function _edit_record_auto(p_table text, p_id text, p_label text, p_changes jsonb, p_reason text, p_note text default null) returns bigint
language plpgsql security definer set search_path = public, extensions as $$
declare v bigint;
begin
  insert into _edit_requests (requested_by, requester_role, target_table, target_id, target_label, changes, reason, locked_reason, status, decided_by, decided_at, decision_note, auto)
  values (_caller_id(), coalesce(_role(), 'super_admin'), p_table, p_id, p_label, p_changes, coalesce(nullif(btrim(p_reason), ''), 'Changed directly by the super administrator'),
          coalesce(p_note, 'Done directly by the super administrator'), 'approved', _caller_id(), now(), 'Auto-approved: done directly by the super administrator', true)
  returning id into v;
  return v;
end $$;
revoke all on function _edit_record_auto(text, text, text, jsonb, text, text) from public, anon, authenticated;

create or replace function _caller_name() returns text language sql stable security definer set search_path = public, extensions as
$$ select coalesce((select name from _users where id = _caller_id()), 'The super administrator') $$;
revoke all on function _caller_name() from public, anon, authenticated;

-- ───────── a locked mark corrected by the super administrator ─────────
create or replace function _marks_correct(p_assessment bigint, p_student bigint, p_status text, p_score numeric, p_reason text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare a _assessments; m _marks; v_new_score numeric; v_label text; v_old text; v_new text; v_id bigint;
begin
  if not _is_super() or _role() <> 'super_admin' then return _err('Only the super administrator can correct a locked mark.'); end if;
  if length(trim(coalesce(p_reason, ''))) < 5 then return _err('Write why this correction is needed (at least 5 characters).'); end if;
  select * into a from _assessments where id = p_assessment; if not found then return _err('That assessment does not exist.'); end if;
  if p_status not in ('present', 'absent', 'excused') then return _err('Choose present, absent or excused.'); end if;
  v_new_score := case when p_status = 'present' then p_score end;
  if p_status = 'present' and v_new_score is null then return _err('Type the mark.'); end if;
  if v_new_score is not null and (v_new_score < 0 or v_new_score > a.max_score) then return _err('The mark must be between 0 and ' || a.max_score::text || '.'); end if;
  if not exists (select 1 from _a_learners(p_assessment) l where l.student_id = p_student) then return _err('This learner is not in this class.'); end if;
  select * into m from _marks where assessment_id = p_assessment and student_id = p_student;
  if m.id is not null and m.status = p_status and m.score is not distinct from v_new_score then return _err('Nothing is different from the current mark.'); end if;
  perform set_config('elf.apply_edit', 'on', true);
  insert into _marks (assessment_id, student_id, status, score, entered_by) values (p_assessment, p_student, p_status, v_new_score, _caller_id())
    on conflict (assessment_id, student_id) do update set status = excluded.status, score = excluded.score, updated_at = now();
  perform set_config('elf.apply_edit', 'off', true);
  insert into _audit_log (user_id, role, action, entity, entity_id, detail)
    values (_caller_id(), _role(), 'mark_corrected', '_marks', p_assessment::text || ':' || p_student::text,
            jsonb_build_object('from', jsonb_build_object('status', m.status, 'score', m.score), 'to', jsonb_build_object('status', p_status, 'score', v_new_score), 'reason', trim(p_reason)));
  select s.first_name || ' ' || s.last_name || ' · ' || a.title || ' (' || sub.name || ', ' || _p_class_name(a.class_id, a.year_id) || ')' into v_label
    from _students s, _subjects sub where s.id = p_student and sub.id = a.subject_id;
  v_id := _edit_record_auto('_marks', p_assessment::text || ':' || p_student::text, 'Mark: ' || coalesce(v_label, ''),
            jsonb_build_object('status', jsonb_build_object('from', m.status, 'to', p_status), 'score', jsonb_build_object('from', m.score, 'to', v_new_score)), trim(p_reason), 'Locked mark corrected by the super administrator');
  v_old := case when m.id is null then 'no mark' when m.status = 'present' then m.score::text else m.status end;
  v_new := case when p_status = 'present' then v_new_score::text else p_status end;
  perform _notify_staff(a.class_id, a.year_id, 'Mark corrected', _caller_name() || ' corrected a mark in ' || a.title || ' (' || (select name from _subjects where id = a.subject_id) || ', ' || _p_class_name(a.class_id, a.year_id)
          || '): ' || (select first_name || ' ' || last_name from _students where id = p_student) || ' ' || v_old || ' → ' || v_new || '. Reason: ' || trim(p_reason), '#/approvals', 'info', a.subject_id);
  return jsonb_build_object('ok', true, 'record', v_id);
end $$;

-- ───────── marks changed by the super administrator in Marks entry (not locked) ─────────
create or replace function _trail_marks_upd() returns trigger language plpgsql security definer set search_path = public, extensions as $$
declare g record;
begin
  if _role() is distinct from 'super_admin' or coalesce(current_setting('elf.apply_edit', true), 'off') = 'on' then return null; end if;
  insert into _edit_requests (requested_by, requester_role, target_table, target_id, target_label, changes, reason, locked_reason, status, decided_by, decided_at, decision_note, auto)
  select _caller_id(), 'super_admin', '_marks', n.assessment_id || ':' || n.student_id,
         'Mark: ' || s.first_name || ' ' || s.last_name || ' · ' || a.title || ' (' || sub.name || ', ' || _p_class_name(a.class_id, a.year_id) || ')',
         jsonb_build_object('status', jsonb_build_object('from', o.status, 'to', n.status), 'score', jsonb_build_object('from', o.score, 'to', n.score)),
         'Changed directly by the super administrator', 'Done directly by the super administrator', 'approved', _caller_id(), now(), 'Auto-approved: done directly by the super administrator', true
    from nt n join ot o on o.id = n.id join _assessments a on a.id = n.assessment_id join _subjects sub on sub.id = a.subject_id join _students s on s.id = n.student_id
   where (o.status, o.score) is distinct from (n.status, n.score);
  for g in select a.id, a.title, a.class_id, a.year_id, a.subject_id, count(*) c from nt n join ot o on o.id = n.id join _assessments a on a.id = n.assessment_id
            where (o.status, o.score) is distinct from (n.status, n.score) group by 1, 2, 3, 4, 5 loop
    perform _notify_staff(g.class_id, g.year_id, 'Marks changed', _caller_name() || ' changed ' || g.c || (case when g.c = 1 then ' mark' else ' marks' end) || ' in ' || g.title || ' (' || (select name from _subjects where id = g.subject_id) || ', '
            || _p_class_name(g.class_id, g.year_id) || ').', '#/approvals', 'info', g.subject_id);
  end loop;
  return null;
end $$;
create or replace function _trail_marks_ins() returns trigger language plpgsql security definer set search_path = public, extensions as $$
declare g record;
begin
  if _role() is distinct from 'super_admin' or coalesce(current_setting('elf.apply_edit', true), 'off') = 'on' then return null; end if;
  insert into _edit_requests (requested_by, requester_role, target_table, target_id, target_label, changes, reason, locked_reason, status, decided_by, decided_at, decision_note, auto)
  select _caller_id(), 'super_admin', '_marks', n.assessment_id || ':' || n.student_id,
         'Mark: ' || s.first_name || ' ' || s.last_name || ' · ' || a.title || ' (' || sub.name || ', ' || _p_class_name(a.class_id, a.year_id) || ')',
         jsonb_build_object('status', jsonb_build_object('from', null, 'to', n.status), 'score', jsonb_build_object('from', null, 'to', n.score)),
         'Entered directly by the super administrator', 'Done directly by the super administrator', 'approved', _caller_id(), now(), 'Auto-approved: done directly by the super administrator', true
    from nt n join _assessments a on a.id = n.assessment_id join _subjects sub on sub.id = a.subject_id join _students s on s.id = n.student_id;
  for g in select a.id, a.title, a.class_id, a.year_id, a.subject_id, count(*) c from nt n join _assessments a on a.id = n.assessment_id group by 1, 2, 3, 4, 5 loop
    perform _notify_staff(g.class_id, g.year_id, 'Marks entered', _caller_name() || ' entered ' || g.c || (case when g.c = 1 then ' mark' else ' marks' end) || ' in ' || g.title || ' (' || (select name from _subjects where id = g.subject_id) || ', '
            || _p_class_name(g.class_id, g.year_id) || ').', '#/approvals', 'info', g.subject_id);
  end loop;
  return null;
end $$;
drop trigger if exists _marks_trail_upd on _marks; drop trigger if exists _marks_trail_ins on _marks;
create trigger _marks_trail_upd after update on _marks referencing old table as ot new table as nt for each statement execute function _trail_marks_upd();
create trigger _marks_trail_ins after insert on _marks referencing new table as nt for each statement execute function _trail_marks_ins();

-- ───────── any other editable row changed directly by the super administrator ─────────
create or replace function _trail_row() returns trigger language plpgsql security definer set search_path = public, extensions as $$
declare tg _edit_targets; k text; ch jsonb := '{}'::jsonb; o jsonb := to_jsonb(old); n jsonb := to_jsonb(new); idv text;
begin
  if _role() is distinct from 'super_admin' or coalesce(current_setting('elf.apply_edit', true), 'off') = 'on' then return null; end if;
  select * into tg from _edit_targets where table_name = tg_table_name; if not found then return null; end if;
  foreach k in array tg.columns_ok loop
    if o -> k is distinct from n -> k then ch := ch || jsonb_build_object(k, jsonb_build_object('from', o -> k, 'to', n -> k)); end if;
  end loop;
  if ch = '{}'::jsonb then return null; end if;
  idv := n ->> tg.id_column;
  perform _edit_record_auto(tg.table_name, idv, tg.label || ' ' || coalesce(n ->> 'display_name', n ->> 'name', n ->> 'title', idv), ch, null);
  perform _notify(u.id, 'Changed by the super administrator', _caller_name() || ' changed ' || tg.label || ' ' || coalesce(n ->> 'display_name', n ->> 'name', n ->> 'title', idv) || '.', '#/approvals', 'info')
    from _users u where u.role = 'admin';
  return null;
end $$;
do $do$
declare t text;
begin
  for t in select table_name from _edit_targets where table_name <> '_marks' loop
    execute format('drop trigger if exists _trail_row on %I', t);
    execute format('create trigger _trail_row after update on %I for each row execute function _trail_row()', t);
  end loop;
end $do$;

-- ───────── reverse an approved change ─────────
create or replace function _edit_reverse(p_id bigint, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare r _edit_requests; tg _edit_targets; v_row jsonb; k text; stale text[] := '{}'; v_a bigint; v_s bigint; m _marks; cur jsonb;
begin
  if not _is_super() or _role() <> 'super_admin' then return _err('Only the super administrator can reverse a change.'); end if;
  select * into r from _edit_requests where id = p_id for update;
  if r.id is null then return _err('Record not found.'); end if;
  if r.status <> 'approved' then return _err('Only an approved change can be reversed (this one is ' || r.status || ').'); end if;
  if length(trim(coalesce(p_note, ''))) < 3 then return _err('Write a short reason for reversing.'); end if;
  if r.target_table = '_marks' then
    v_a := split_part(r.target_id, ':', 1)::bigint; v_s := split_part(r.target_id, ':', 2)::bigint;
    select * into m from _marks where assessment_id = v_a and student_id = v_s;
    cur := jsonb_build_object('status', m.status, 'score', m.score);
    for k in select jsonb_object_keys(r.changes) loop
      if cur -> k is distinct from r.changes -> k -> 'to' then stale := stale || k; end if;
    end loop;
    if array_length(stale, 1) > 0 then return _err('The mark was changed again after this record, so it cannot be reversed automatically. Correct it by hand.'); end if;
    perform set_config('elf.apply_edit', 'on', true);
    if r.changes -> 'status' ->> 'from' is null then
      delete from _marks where assessment_id = v_a and student_id = v_s;
    else
      update _marks set status = r.changes -> 'status' ->> 'from', score = nullif(r.changes -> 'score' ->> 'from', '')::numeric, updated_at = now() where assessment_id = v_a and student_id = v_s;
    end if;
    perform set_config('elf.apply_edit', 'off', true);
    perform _notify_staff((select class_id from _assessments where id = v_a), (select year_id from _assessments where id = v_a), 'Change reversed',
            _caller_name() || ' reversed an earlier change: ' || r.target_label || '. Reason: ' || trim(p_note), '#/approvals', 'info', (select subject_id from _assessments where id = v_a));
  else
    select * into tg from _edit_targets where table_name = r.target_table;
    execute format('select to_jsonb(t) from %I t where %I::text = $1', tg.table_name, tg.id_column) into v_row using r.target_id;
    if v_row is null then return _err('The record no longer exists.'); end if;
    for k in select jsonb_object_keys(r.changes) loop
      if v_row -> k is distinct from r.changes -> k -> 'to' then stale := stale || k; end if;
    end loop;
    if array_length(stale, 1) > 0 then return _err('The value was changed again after this record (' || array_to_string(stale, ', ') || '), so it cannot be reversed automatically.'); end if;
    perform set_config('elf.apply_edit', 'on', true);
    for k in select jsonb_object_keys(r.changes) loop
      execute format('update %I set %I = (jsonb_populate_record(null::%I, $1)).%I where %I::text = $2', tg.table_name, k, tg.table_name, k, tg.id_column) using jsonb_build_object(k, r.changes -> k -> 'from'), r.target_id;
    end loop;
    perform set_config('elf.apply_edit', 'off', true);
    perform _notify(r.requested_by, 'A change was reversed', _caller_name() || ' reversed: ' || r.target_label || '. Reason: ' || trim(p_note), '#/approvals', 'info') where r.requested_by is distinct from _caller_id();
  end if;
  update _edit_requests set status = 'reversed', reversed_at = now(), reversed_by = _caller_id(), reverse_note = trim(p_note) where id = p_id;
  insert into _audit_log (user_id, role, action, entity, entity_id, detail) values (_caller_id(), _role(), 'edit_reversed', r.target_table, r.target_id, jsonb_build_object('request', p_id, 'changes', r.changes, 'note', trim(p_note)));
  return jsonb_build_object('ok', true, 'status', 'reversed');
end $$;
grant execute on function _marks_correct(bigint, bigint, text, numeric, text), _edit_reverse(bigint, text) to anon, authenticated;

-- an auto-approved record needs nobody's decision, so it must not send "Approval needed" to the super administrators
do $do$
declare d text;
begin
  d := pg_get_functiondef('_edit_request_notice()'::regprocedure);
  if position('new.auto' in d) = 0 then
    d := replace(d, $a$if tg_op = 'INSERT' then$a$, $b$if tg_op = 'INSERT' and coalesce(new.auto, false) then return null;
  elsif tg_op = 'INSERT' then$b$);
    execute d;
  end if;
end $do$;

commit;
notify pgrst, 'reload schema';
select 'ok: 051_admin_trail' as result;
