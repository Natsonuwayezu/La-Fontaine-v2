-- 017  Marks database: a markbook grid per class, subject and term, and corrections to locked marks.
-- Run on the clone AFTER 015. It adds functions only; it changes no data.
begin;

-- ───────── 1. a mark can be changed by request ─────────
insert into _edit_targets (table_name, id_column, columns_ok, label) values ('_marks', 'id', array['status','score'], 'Mark')
on conflict (table_name) do update set columns_ok = excluded.columns_ok, label = excluded.label;

-- ───────── 2. approving a request for a mark (the rest is unchanged from 009) ─────────
create or replace function _decide_edit(p_id bigint, p_approve boolean, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare r _edit_requests; tg _edit_targets; v_row jsonb; k text; v jsonb; stale text[] := '{}';
begin
  if not _is_super() then return _err('Only the super administrator can decide.'); end if;
  select * into r from _edit_requests where id = p_id for update;
  if r.id is null then return _err('Request not found.'); end if;
  if r.status <> 'pending' then return _err('This request was already ' || r.status || '.'); end if;
  if not p_approve then
    if length(trim(coalesce(p_note, ''))) < 3 then return _err('Write a short reason for refusing.'); end if;
    update _edit_requests set status = 'rejected', decided_by = _caller_id(), decided_at = now(), decision_note = trim(p_note) where id = p_id;
    insert into _audit_log (user_id, role, action, entity, entity_id, detail) values (_caller_id(), _role(), 'edit_rejected', r.target_table, r.target_id, jsonb_build_object('request', p_id, 'note', p_note));
    return jsonb_build_object('ok', true, 'status', 'rejected');
  end if;
  if r.target_table = '_marks' then
    -- a mark is addressed as "assessment:student"; the row may not exist yet (a missing mark)
    declare v_a bigint := split_part(r.target_id, ':', 1)::bigint; v_s bigint := split_part(r.target_id, ':', 2)::bigint;
            m _marks; v_status text; v_score numeric; cur jsonb;
    begin
      select * into m from _marks where assessment_id = v_a and student_id = v_s;
      cur := jsonb_build_object('status', m.status, 'score', m.score);
      for k in select jsonb_object_keys(r.changes) loop
        if cur -> k is distinct from r.changes -> k -> 'from' then stale := stale || k; end if;
      end loop;
      if array_length(stale, 1) > 0 then
        update _edit_requests set status = 'stale', decided_by = _caller_id(), decided_at = now(),
          decision_note = 'The mark changed after the request was made.' where id = p_id;
        return _err('The mark is no longer the one the request was based on. The request was closed. Ask for it again.');
      end if;
      v_status := coalesce(r.changes -> 'status' ->> 'to', m.status, 'present');
      v_score := case when r.changes ? 'score' then nullif(r.changes -> 'score' ->> 'to', '')::numeric else m.score end;
      perform set_config('elf.apply_edit', 'on', true);
      insert into _marks (assessment_id, student_id, status, score, entered_by) values (v_a, v_s, v_status, v_score, r.requested_by)
        on conflict (assessment_id, student_id) do update set status = excluded.status, score = excluded.score, updated_at = now();
      perform set_config('elf.apply_edit', 'off', true);
      update _edit_requests set status = 'approved', decided_by = _caller_id(), decided_at = now(), decision_note = nullif(trim(coalesce(p_note, '')), '') where id = p_id;
      insert into _audit_log (user_id, role, action, entity, entity_id, detail) values (_caller_id(), _role(), 'edit_approved', '_marks', r.target_id, jsonb_build_object('request', p_id, 'changes', r.changes));
      return jsonb_build_object('ok', true, 'status', 'approved');
    end;
  end if;
  select * into tg from _edit_targets where table_name = r.target_table;
  execute format('select to_jsonb(t) from %I t where %I::text = $1', tg.table_name, tg.id_column) into v_row using r.target_id;
  if v_row is null then return _err('The record no longer exists.'); end if;
  for k in select jsonb_object_keys(r.changes) loop
    if v_row -> k is distinct from r.changes -> k -> 'from' then stale := stale || k; end if;
  end loop;
  if array_length(stale, 1) > 0 then
    update _edit_requests set status = 'stale', decided_by = _caller_id(), decided_at = now(),
      decision_note = 'The value changed after the request was made: ' || array_to_string(stale, ', ') where id = p_id;
    return _err('The current value is no longer the one the request was based on (' || array_to_string(stale, ', ') || '). The request was closed. Ask for it again.');
  end if;
  perform set_config('elf.apply_edit', 'on', true);          -- lasts for this transaction only
  for k in select jsonb_object_keys(r.changes) loop
    v := r.changes -> k -> 'to';
    execute format('update %I set %I = (jsonb_populate_record(null::%I, $1)).%I where %I::text = $2', tg.table_name, k, tg.table_name, k, tg.id_column)
      using jsonb_build_object(k, v), r.target_id;
  end loop;
  perform set_config('elf.apply_edit', 'off', true);
  update _edit_requests set status = 'approved', decided_by = _caller_id(), decided_at = now(), decision_note = nullif(trim(coalesce(p_note, '')), '') where id = p_id;
  insert into _audit_log (user_id, role, action, entity, entity_id, detail) values (_caller_id(), _role(), 'edit_approved', r.target_table, r.target_id, jsonb_build_object('request', p_id, 'changes', r.changes));
  return jsonb_build_object('ok', true, 'status', 'approved');
end $$;

-- ───────── 3. the markbook grid ─────────
-- one class, one subject, one term: learners down the side, assessments across the top
create or replace function _marks_grid(p_year bigint, p_term bigint, p_class bigint, p_subject bigint) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare y bigint := _p_year(p_year); res jsonb;
begin
  if _role() not in ('super_admin', 'admin', 'teacher') then raise exception 'NOT_ALLOWED: this page is for teachers and administrators'; end if;
  if not _a_can_view(p_class, p_subject, y) then raise exception 'NOT_ALLOWED: this class and subject are not yours'; end if;
  if not exists (select 1 from _terms where id = p_term and year_id = y) then raise exception 'NOT_FOUND: that term is not in this year'; end if;
  select jsonb_build_object(
    'class_name', _p_class_name(p_class, y), 'subject_name', (select name from _subjects where id = p_subject), 'term_name', (select name from _terms where id = p_term),
    'role', _role(),
    'assessments', coalesce((
      select jsonb_agg(jsonb_build_object('id', a.id, 'title', a.title, 'type_name', ty.name, 'kind', ty.kind, 'max', a.max_score, 'held_on', a.held_on, 'is_locked', a.is_locked,
               'lock_reason', coalesce(_lock_reason(a.year_id, a.term_id), case when a.is_locked then 'This assessment is locked.' end),
               'can_enter', _a_can_enter(a.class_id, a.subject_id, a.year_id),
               'entered', (select count(*) from _marks m where m.assessment_id = a.id))
             order by a.held_on nulls last, a.id)
        from _assessments a join _assessment_types ty on ty.id = a.type_id
       where a.year_id = y and a.term_id = p_term and a.class_id = p_class and a.subject_id = p_subject), '[]'::jsonb),
    'learners', coalesce((
      select jsonb_agg(jsonb_build_object('student_id', s.id, 'code', s.student_code, 'name', s.last_name || ' ' || s.first_name, 'gender', s.gender, 'student_status', s.status,
               'in_class', exists (select 1 from _enrollments e where e.student_id = s.id and e.class_id = p_class and e.year_id = y and e.status <> 'left'),
               'cells', coalesce((select jsonb_object_agg(m.assessment_id::text, jsonb_build_object('s', m.status, 'v', m.score))
                                    from _marks m join _assessments a on a.id = m.assessment_id
                                   where m.student_id = s.id and a.year_id = y and a.term_id = p_term and a.class_id = p_class and a.subject_id = p_subject), '{}'::jsonb))
             order by s.last_name, s.first_name, s.id)
        from _students s
       where s.deleted_at is null and (
              exists (select 1 from _enrollments e where e.student_id = s.id and e.class_id = p_class and e.year_id = y and e.status <> 'left')
           or exists (select 1 from _marks m join _assessments a on a.id = m.assessment_id where m.student_id = s.id and a.year_id = y and a.term_id = p_term and a.class_id = p_class and a.subject_id = p_subject))), '[]'::jsonb),
    'pending', coalesce((select jsonb_agg(target_id) from _edit_requests where target_table = '_marks' and status = 'pending'
                          and split_part(target_id, ':', 1)::bigint in (select id from _assessments where year_id = y and term_id = p_term and class_id = p_class and subject_id = p_subject)), '[]'::jsonb)
  ) into res;
  return res;
end $$;

-- ───────── 4. ask for a correction (teacher of that subject, or an administrator) ─────────
create or replace function _marks_ask_change(p_assessment bigint, p_student bigint, p_status text, p_score numeric, p_reason text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare a _assessments; m _marks; why text; v_changes jsonb := '{}'::jsonb; v_id bigint; v_tid text; v_label text; v_name text; v_new_score numeric;
begin
  if _caller_id() is null then return _err('Please sign in again.'); end if;
  select * into a from _assessments where id = p_assessment; if not found then return _err('That assessment does not exist.'); end if;
  if _role() = 'super_admin' then return _err('You are the super administrator: use "Correct now" instead.'); end if;
  if not (_role() = 'admin' or (_role() = 'teacher' and _a_can_enter(a.class_id, a.subject_id, a.year_id))) then return _err('You can only ask for changes to your own subjects.'); end if;
  if length(trim(coalesce(p_reason, ''))) < 5 then return _err('Write why this correction is needed (at least 5 characters).'); end if;
  if p_status not in ('present', 'absent', 'excused') then return _err('Choose present, absent or excused.'); end if;
  v_new_score := case when p_status = 'present' then p_score end;
  if p_status = 'present' and v_new_score is null then return _err('Type the mark.'); end if;
  if v_new_score is not null and (v_new_score < 0 or v_new_score > a.max_score) then return _err('The mark must be between 0 and ' || a.max_score::text || '.'); end if;
  why := coalesce(_lock_reason(a.year_id, a.term_id), case when a.is_locked then 'This assessment is locked.' end);
  if why is null then
    return _err(case when _role() = 'admin' then 'This assessment is open. Ask the subject teacher to change it in Marks entry.' else 'This assessment is open. Change it in Marks entry, no request is needed.' end);
  end if;
  if not exists (select 1 from _a_learners(p_assessment) l where l.student_id = p_student) then return _err('This learner is not in this class.'); end if;
  select * into m from _marks where assessment_id = p_assessment and student_id = p_student;
  if m.id is not null and m.status = p_status and m.score is not distinct from v_new_score then return _err('Nothing is different from the current mark.'); end if;
  if m.id is null or m.status is distinct from p_status then v_changes := v_changes || jsonb_build_object('status', jsonb_build_object('from', to_jsonb(m.status), 'to', to_jsonb(p_status))); end if;
  if m.score is distinct from v_new_score then v_changes := v_changes || jsonb_build_object('score', jsonb_build_object('from', to_jsonb(m.score), 'to', to_jsonb(v_new_score))); end if;
  v_tid := p_assessment::text || ':' || p_student::text;
  if exists (select 1 from _edit_requests where target_table = '_marks' and target_id = v_tid and status = 'pending') then return _err('A correction for this mark is already waiting for approval.'); end if;
  select last_name || ' ' || first_name into v_name from _students where id = p_student;
  v_label := 'Mark: ' || v_name || ' · ' || a.title || ' (' || (select name from _subjects where id = a.subject_id) || ', ' || _p_class_name(a.class_id, a.year_id) || ')';
  insert into _edit_requests (requested_by, requester_role, target_table, target_id, target_label, changes, reason, locked_reason)
    values (_caller_id(), _role(), '_marks', v_tid, v_label, v_changes, trim(p_reason), why) returning id into v_id;
  insert into _audit_log (user_id, role, action, entity, entity_id, detail) values (_caller_id(), _role(), 'edit_requested', '_marks', v_tid, jsonb_build_object('request', v_id, 'changes', v_changes, 'reason', trim(p_reason)));
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

-- ───────── 5. correct now (super administrator only, with a written reason) ─────────
create or replace function _marks_correct(p_assessment bigint, p_student bigint, p_status text, p_score numeric, p_reason text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare a _assessments; m _marks; v_new_score numeric;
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
  return jsonb_build_object('ok', true);
end $$;

grant execute on function _marks_grid(bigint, bigint, bigint, bigint), _marks_ask_change(bigint, bigint, text, numeric, text), _marks_correct(bigint, bigint, text, numeric, text), _decide_edit(bigint, boolean, text) to anon, authenticated;

commit;
notify pgrst, 'reload schema';
select 'ok: 017_marks_database' as result;
