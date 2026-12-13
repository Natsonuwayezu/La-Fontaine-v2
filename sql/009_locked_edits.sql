-- 009_locked_edits.sql
-- Stage 1b: locked data is protected by the database itself.
--   * Data that belongs to a term or year can only change while that year AND term are active and not locked.
--   * Anything else is stored as an edit REQUEST (who, what, old value, new value, why). Nothing touches real data.
--   * Only the super administrator can approve. Approval applies the change through the one door below,
--     and the normal audit trigger records it.
-- Run after 006, 007, 008. TEST database only. Safe to run more than once.

-- ───────── 1. which tables may be changed through a request ─────────
create table if not exists _edit_targets (
  table_name  text primary key,
  id_column   text not null default 'id',
  columns_ok  text[] not null,           -- only these columns can be requested
  label       text not null              -- readable name shown on the Approvals page
);
alter table _edit_targets enable row level security;
insert into _edit_targets (table_name, id_column, columns_ok, label) values
  ('_subject_profiles', 'id', array['display_name','test_max','exam_max','midterm_max','is_core','sort_order'], 'Report profile row')
on conflict (table_name) do update set columns_ok = excluded.columns_ok, label = excluded.label;
-- Later pages add their own row here (marks, assessments, fee lines...), nothing else changes.

-- ───────── 2. the requests ─────────
create table if not exists _edit_requests (
  id            bigint generated always as identity primary key,
  created_at    timestamptz not null default now(),
  requested_by  bigint not null references _users(id),
  requester_role text not null,
  target_table  text not null references _edit_targets(table_name),
  target_id     text not null,
  target_label  text not null,           -- "Report profile row: Mathematics (Upper primary, 2025-2026)"
  changes       jsonb not null,          -- { "column": {"from": ..., "to": ...} }
  reason        text not null,
  locked_reason text not null,           -- why it could not be edited directly
  status        text not null default 'pending' check (status in ('pending','approved','rejected','withdrawn','stale')),
  decided_by    bigint references _users(id),
  decided_at    timestamptz,
  decision_note text
);
create index if not exists _edit_requests_status_idx on _edit_requests (status, created_at desc);
create unique index if not exists _edit_requests_one_pending on _edit_requests (target_table, target_id) where status = 'pending';
alter table _edit_requests enable row level security;
drop policy if exists p_edit_read on _edit_requests;
create policy p_edit_read on _edit_requests for select to anon, authenticated
  using (_is_admin() or requested_by = _caller_id());
revoke all on _edit_requests, _edit_targets from anon, authenticated;
grant select on _edit_requests to anon, authenticated;

-- ───────── 3. is this year/term open for changes? (NULL = yes, otherwise the plain-words reason) ─────────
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
  end if;
  return null;
end $$;

-- ───────── 4. the guard you attach to any table that holds year/term data ─────────
-- create trigger x_guard before insert or update or delete on <table>
--   for each row execute function _guard_locked('term_id', 'is_locked');      -- term column, optional row-lock column
-- A year-only table passes 'year_id' as the first argument and 'year' as the third:  ('year_id','','year')
create or replace function _guard_locked() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare j jsonb := to_jsonb(coalesce(NEW, OLD)); v_col text := coalesce(TG_ARGV[0], 'term_id'); v_lock text := nullif(coalesce(TG_ARGV[1], ''), '');
        v_mode text := coalesce(TG_ARGV[2], 'term'); v_year bigint; v_term bigint; v_why text;
begin
  if coalesce(current_setting('elf.apply_edit', true), 'off') = 'on' then return coalesce(NEW, OLD); end if;   -- approved edits only
  if v_mode = 'year' then v_year := (j->>v_col)::bigint;
  else v_term := (j->>v_col)::bigint; select year_id into v_year from _terms where id = v_term; end if;
  v_why := _lock_reason(v_year, v_term);
  if v_why is null and v_lock is not null and coalesce((to_jsonb(OLD)->>v_lock)::boolean, false) then v_why := 'This record is locked.'; end if;
  if v_why is not null then raise exception 'LOCKED: %', v_why; end if;
  return coalesce(NEW, OLD);
end $$;

-- Report profiles only block CLOSED years (an open year that is not the active one can still be prepared).
create or replace function _guard_locked_profile() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare v_year bigint := coalesce(NEW.year_id, OLD.year_id);
begin
  if coalesce(current_setting('elf.apply_edit', true), 'off') = 'on' then return coalesce(NEW, OLD); end if;
  if exists (select 1 from _years where id = v_year and is_locked) then
    raise exception 'LOCKED: % is closed.', (select name from _years where id = v_year);
  end if;
  return coalesce(NEW, OLD);
end $$;
drop trigger if exists _subject_profiles_guard on _subject_profiles;
create trigger _subject_profiles_guard before insert or update or delete on _subject_profiles
  for each row execute function _guard_locked_profile();

-- ───────── 5. ask for a change ─────────
create or replace function _request_edit(p_table text, p_id text, p_changes jsonb, p_reason text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare tg _edit_targets; v_row jsonb; v_changes jsonb := '{}'::jsonb; k text; v_to jsonb; v_why text; v_label text; v_year bigint; v_term bigint; v_id bigint; v_name text;
begin
  if _caller_id() is null then return _err('Please sign in again.'); end if;
  if length(trim(coalesce(p_reason, ''))) < 5 then return _err('Write why this change is needed (at least 5 characters).'); end if;
  select * into tg from _edit_targets where table_name = p_table;
  if tg.table_name is null then return _err('This kind of record cannot be changed by request.'); end if;
  execute format('select to_jsonb(t) from %I t where %I::text = $1', tg.table_name, tg.id_column) into v_row using p_id;
  if v_row is null then return _err('That record no longer exists.'); end if;
  for k in select jsonb_object_keys(coalesce(p_changes, '{}'::jsonb)) loop
    if not (k = any (tg.columns_ok)) then return _err('The field "' || k || '" cannot be changed by request.'); end if;
    v_to := p_changes -> k;
    if v_row -> k is distinct from v_to then v_changes := v_changes || jsonb_build_object(k, jsonb_build_object('from', v_row -> k, 'to', v_to)); end if;
  end loop;
  if v_changes = '{}'::jsonb then return _err('Nothing is different from the current value.'); end if;
  -- the request is only for locked data: an open record is edited directly
  v_year := nullif(v_row ->> 'year_id', '')::bigint; v_term := nullif(v_row ->> 'term_id', '')::bigint;
  if v_year is null and v_term is not null then select year_id into v_year from _terms where id = v_term; end if;
  if p_table = '_subject_profiles' then
    select case when is_locked then name || ' is closed.' end into v_why from _years where id = v_year;
  else v_why := _lock_reason(v_year, v_term); end if;
  if v_why is null then return _err('This record is open. Edit it directly, no request is needed.'); end if;
  if exists (select 1 from _edit_requests where target_table = p_table and target_id = p_id and status = 'pending') then
    return _err('A change for this record is already waiting for approval.'); end if;
  v_label := tg.label;
  if p_table = '_subject_profiles' then
    v_label := tg.label || ': ' || (v_row ->> 'display_name') || ' (' || (v_row ->> 'report_group') || ', ' || (select name from _years where id = v_year) || ')';
  end if;
  insert into _edit_requests (requested_by, requester_role, target_table, target_id, target_label, changes, reason, locked_reason)
    values (_caller_id(), _role(), p_table, p_id, v_label, v_changes, trim(p_reason), v_why) returning id into v_id;
  insert into _audit_log (user_id, role, action, entity, entity_id, detail)
    values (_caller_id(), _role(), 'edit_requested', p_table, p_id, jsonb_build_object('request', v_id, 'changes', v_changes, 'reason', trim(p_reason)));
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

-- ───────── 6. withdraw your own request ─────────
create or replace function _withdraw_edit(p_id bigint) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
begin
  update _edit_requests set status = 'withdrawn', decided_at = now() where id = p_id and status = 'pending' and requested_by = _caller_id();
  if not found then return _err('Only your own waiting requests can be withdrawn.'); end if;
  return jsonb_build_object('ok', true);
end $$;

-- ───────── 7. decide (super administrator only) ─────────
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

grant execute on function _request_edit(text,text,jsonb,text), _withdraw_edit(bigint), _decide_edit(bigint,boolean,text), _lock_reason(bigint,bigint) to anon, authenticated;

insert into _settings (key, value, is_public) values ('allow_edit_completed_terms', 'false', false) on conflict (key) do nothing;
notify pgrst, 'reload schema';
select 'ok: 009_locked_edits' as result;
