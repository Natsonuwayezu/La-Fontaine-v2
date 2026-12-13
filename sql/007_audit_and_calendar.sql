-- 007_audit_and_calendar.sql
-- Stage 1: audit trail written by the database, and the checked functions for years and terms.
-- Run after 006. Safe to run more than once. TEST database only.
--
-- Years, terms and class-by-year rows can only be changed through the functions below, so no rule
-- (one active year, dates in order, closed years read-only) can be skipped from the browser.

-- ───────── audit trigger: who changed what, written by the database ─────────
create or replace function _audit_trigger() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare o jsonb; n jsonb; src jsonb; chg jsonb := '{}'::jsonb; k text; v_id text; v_detail jsonb;
begin
  o := case when TG_OP in ('UPDATE','DELETE') then to_jsonb(OLD) end;
  n := case when TG_OP in ('INSERT','UPDATE') then to_jsonb(NEW) end;
  src := coalesce(n, o);
  v_id := coalesce(src->>'id',
            case when src ? 'class_id' then (src->>'class_id') || '/' || (src->>'year_id')
                 when src ? 'role'     then (src->>'key') || '/' || (src->>'role')
                 else src->>'key' end);
  if TG_OP = 'UPDATE' then
    for k in select jsonb_object_keys(n) loop
      if k in ('updated_at','updated_by') then continue; end if;
      if n->k is distinct from o->k then chg := chg || jsonb_build_object(k, jsonb_build_object('from', o->k, 'to', n->k)); end if;
    end loop;
    if chg = '{}'::jsonb then return NEW; end if;
    v_detail := jsonb_build_object('changed', chg);
  elsif TG_OP = 'INSERT' then v_detail := jsonb_build_object('new', n);
  else v_detail := jsonb_build_object('old', o);
  end if;
  if TG_TABLE_NAME = '_settings' and (src->>'key') ~* '(password|secret|token|key_hash)' then v_detail := jsonb_build_object('masked', true); end if;
  insert into _audit_log (user_id, role, action, entity, entity_id, detail)
    values (_caller_id(), _role(), lower(TG_OP), TG_TABLE_NAME, v_id, v_detail);
  return coalesce(NEW, OLD);
end $$;

do $$
declare t text;
begin
  foreach t in array array['_years','_terms','_classes','_class_years','_subjects','_subject_profiles','_grading_scale','_settings','_feature_flags'] loop
    execute format('drop trigger if exists %I on %I', t || '_audit', t);
    execute format('create trigger %I after insert or update or delete on %I for each row execute function _audit_trigger()', t || '_audit', t);
  end loop;
end $$;

-- a closed year's report profiles cannot be changed, however the change is attempted
create or replace function _guard_locked_year() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare v_year bigint := coalesce(NEW.year_id, OLD.year_id);
begin
  if exists (select 1 from _years where id = v_year and is_locked) then
    raise exception 'This year is closed and cannot be changed.';
  end if;
  return coalesce(NEW, OLD);
end $$;
drop trigger if exists _subject_profiles_guard on _subject_profiles;
create trigger _subject_profiles_guard before insert or update or delete on _subject_profiles for each row execute function _guard_locked_year();

-- years, terms and class rows: no direct writes from the browser
revoke insert, update, delete on _years, _terms, _class_years from anon, authenticated;

-- ───────── helpers ─────────
create or replace function _err(p_msg text) returns jsonb language sql immutable as
$$ select jsonb_build_object('ok', false, 'error', p_msg) $$;

-- ───────── years ─────────
create or replace function _create_year(p_name text, p_start date, p_end date, p_copy_from bigint default null, p_copy_profiles boolean default true)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_id bigint; v_name text := trim(coalesce(p_name, '')); v_classes int := 0; v_profiles int := 0; i int;
begin
  if not _is_super() then return _err('Only the super administrator can do this.'); end if;
  if v_name !~ '^[0-9]{4}-[0-9]{4}$' or split_part(v_name, '-', 2)::int <> split_part(v_name, '-', 1)::int + 1 then
    return _err('Write the year like 2027-2028 (two consecutive years).'); end if;
  if p_start is not null and p_end is not null and p_start >= p_end then return _err('The year must end after it starts.'); end if;
  insert into _years (name, start_date, end_date, is_active) values (v_name, p_start, p_end, false) returning id into v_id;
  for i in 1..3 loop insert into _terms (year_id, term_number, name, status) values (v_id, i, 'Term ' || i, 'upcoming'); end loop;
  if p_copy_from is not null then
    insert into _class_years (class_id, year_id, display_name, report_group, teacher_id)
      select class_id, v_id, display_name, report_group, null from _class_years where year_id = p_copy_from;
    get diagnostics v_classes = row_count;
    if coalesce(p_copy_profiles, true) then
      insert into _subject_profiles (year_id, report_group, sort_order, display_name, source_subject_ids, test_max, exam_max, midterm_max, is_core)
        select v_id, report_group, sort_order, display_name, source_subject_ids, test_max, exam_max, midterm_max, is_core from _subject_profiles where year_id = p_copy_from;
      get diagnostics v_profiles = row_count;
    end if;
  end if;
  return jsonb_build_object('ok', true, 'year_id', v_id, 'classes_copied', v_classes, 'profiles_copied', v_profiles);
exception when unique_violation then return _err('A year with this name already exists.');
end $$;

create or replace function _save_year(p_id bigint, p_name text, p_start date, p_end date)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare y _years%rowtype; v_name text := trim(coalesce(p_name, ''));
begin
  if not _is_super() then return _err('Only the super administrator can do this.'); end if;
  select * into y from _years where id = p_id; if not found then return _err('That year does not exist.'); end if;
  if y.is_locked then return _err('This year is closed. Reopen it first.'); end if;
  if v_name !~ '^[0-9]{4}-[0-9]{4}$' or split_part(v_name, '-', 2)::int <> split_part(v_name, '-', 1)::int + 1 then
    return _err('Write the year like 2027-2028 (two consecutive years).'); end if;
  if p_start is not null and p_end is not null and p_start >= p_end then return _err('The year must end after it starts.'); end if;
  update _years set name = v_name, start_date = p_start, end_date = p_end where id = p_id;
  return jsonb_build_object('ok', true);
exception when unique_violation then return _err('A year with this name already exists.');
end $$;

create or replace function _set_active_year(p_id bigint)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare y _years%rowtype; v_missing text;
begin
  if not _is_super() then return _err('Only the super administrator can do this.'); end if;
  select * into y from _years where id = p_id; if not found then return _err('That year does not exist.'); end if;
  if y.is_locked then return _err('This year is closed. Reopen it first.'); end if;
  select string_agg(name, ', ' order by term_number) into v_missing from _terms
    where year_id = p_id and (start_date is null or midterm_date is null or end_date is null);
  if v_missing is not null then return _err('Fill in the start, mid-term and end dates first: ' || v_missing || '.'); end if;
  update _terms set status = 'completed' where status = 'active' and year_id <> p_id;
  update _years set is_active = false where is_active and id <> p_id;
  update _years set is_active = true where id = p_id;
  return jsonb_build_object('ok', true);
end $$;

create or replace function _set_year_locked(p_id bigint, p_locked boolean, p_reason text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare y _years%rowtype; v_reason text := trim(coalesce(p_reason, ''));
begin
  if not _is_super() then return _err('Only the super administrator can do this.'); end if;
  select * into y from _years where id = p_id; if not found then return _err('That year does not exist.'); end if;
  if length(v_reason) < 5 then return _err('Write a reason (at least 5 characters).'); end if;
  if p_locked and y.is_active then return _err('The active year cannot be closed. Make another year active first.'); end if;
  if p_locked = y.is_locked then return _err(case when p_locked then 'This year is already closed.' else 'This year is already open.' end); end if;
  update _years set is_locked = p_locked, locked_at = case when p_locked then now() end, locked_by = case when p_locked then _caller_id() end where id = p_id;
  update _terms set is_locked = p_locked where year_id = p_id;
  insert into _audit_log (user_id, role, action, entity, entity_id, detail)
    values (_caller_id(), _role(), case when p_locked then 'year_closed' else 'year_reopened' end, '_years', p_id::text, jsonb_build_object('reason', v_reason));
  return jsonb_build_object('ok', true);
end $$;

-- ───────── terms ─────────
create or replace function _save_term(p_id bigint, p_start date, p_mid date, p_end date)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare t _terms%rowtype; y _years%rowtype; s record;
begin
  if not _is_super() then return _err('Only the super administrator can do this.'); end if;
  select * into t from _terms where id = p_id; if not found then return _err('That term does not exist.'); end if;
  select * into y from _years where id = t.year_id;
  if y.is_locked or t.is_locked then return _err('This term is locked. Unlock it first.'); end if;
  if p_start is null or p_mid is null or p_end is null then return _err('Start, mid-term and end dates are all required.'); end if;
  if not (p_start <= p_mid and p_mid <= p_end) then return _err('The dates must run in order: start, mid-term, end.'); end if;
  if y.start_date is not null and p_start < y.start_date then return _err('The term starts before the year does (' || y.start_date || ').'); end if;
  if y.end_date is not null and p_end > y.end_date then return _err('The term ends after the year does (' || y.end_date || ').'); end if;
  for s in select name, start_date, end_date from _terms where year_id = t.year_id and id <> p_id and start_date is not null and end_date is not null loop
    if p_start <= s.end_date and p_end >= s.start_date then return _err('These dates overlap ' || s.name || '.'); end if;
  end loop;
  update _terms set start_date = p_start, midterm_date = p_mid, end_date = p_end where id = p_id;
  return jsonb_build_object('ok', true);
end $$;

create or replace function _set_term_status(p_id bigint, p_status text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare t _terms%rowtype; y _years%rowtype;
begin
  if not _is_super() then return _err('Only the super administrator can do this.'); end if;
  if p_status not in ('upcoming','active','completed') then return _err('Unknown state.'); end if;
  select * into t from _terms where id = p_id; if not found then return _err('That term does not exist.'); end if;
  select * into y from _years where id = t.year_id;
  if t.is_locked then return _err('This term is locked. Unlock it first.'); end if;
  if p_status = 'active' then
    if not y.is_active then return _err('Make this year the active year first.'); end if;
    if t.start_date is null or t.midterm_date is null or t.end_date is null then return _err('Fill in this term''s dates first.'); end if;
    update _terms set status = 'completed' where status = 'active' and id <> p_id;
  end if;
  update _terms set status = p_status where id = p_id;
  return jsonb_build_object('ok', true);
end $$;

create or replace function _set_term_locked(p_id bigint, p_locked boolean, p_reason text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare t _terms%rowtype; v_reason text := trim(coalesce(p_reason, ''));
begin
  if not _is_super() then return _err('Only the super administrator can do this.'); end if;
  select * into t from _terms where id = p_id; if not found then return _err('That term does not exist.'); end if;
  if length(v_reason) < 5 then return _err('Write a reason (at least 5 characters).'); end if;
  if p_locked and t.status = 'upcoming' then return _err('A term that has not started cannot be locked.'); end if;
  if p_locked = t.is_locked then return _err(case when p_locked then 'This term is already locked.' else 'This term is already unlocked.' end); end if;
  if not p_locked and exists (select 1 from _years where id = t.year_id and is_locked) then return _err('The year is closed. Reopen the year instead.'); end if;
  update _terms set is_locked = p_locked where id = p_id;
  insert into _audit_log (user_id, role, action, entity, entity_id, detail)
    values (_caller_id(), _role(), case when p_locked then 'term_locked' else 'term_unlocked' end, '_terms', p_id::text, jsonb_build_object('reason', v_reason));
  return jsonb_build_object('ok', true);
end $$;

create or replace function _copy_class_years(p_from bigint, p_to bigint)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare n int;
begin
  if not _is_super() then return _err('Only the super administrator can do this.'); end if;
  if exists (select 1 from _years where id = p_to and is_locked) then return _err('That year is closed.'); end if;
  insert into _class_years (class_id, year_id, display_name, report_group, teacher_id)
    select class_id, p_to, display_name, report_group, null from _class_years where year_id = p_from
    on conflict (class_id, year_id) do nothing;
  get diagnostics n = row_count;
  return jsonb_build_object('ok', true, 'copied', n);
end $$;

-- only people who sign in may call these; each one checks for the super administrator itself
revoke all on function _create_year(text,date,date,bigint,boolean), _save_year(bigint,text,date,date), _set_active_year(bigint), _set_year_locked(bigint,boolean,text),
  _save_term(bigint,date,date,date), _set_term_status(bigint,text), _set_term_locked(bigint,boolean,text), _copy_class_years(bigint,bigint) from public;
grant execute on function _create_year(text,date,date,bigint,boolean), _save_year(bigint,text,date,date), _set_active_year(bigint), _set_year_locked(bigint,boolean,text),
  _save_term(bigint,date,date,date), _set_term_status(bigint,text), _set_term_locked(bigint,boolean,text), _copy_class_years(bigint,bigint) to anon, authenticated;

notify pgrst, 'reload schema';
select 'ok: 007_audit_and_calendar' as result;
