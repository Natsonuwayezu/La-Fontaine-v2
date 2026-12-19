-- 039  Data tools: exports, student import, backup snapshot, interface control, system logs and learner transcripts.
-- Run after 012, 015, 018, 023 and 026. Safe to run twice.
begin;

-- years with their terms, for any signed-in role (used by the export page)
create or replace function _years_list() returns jsonb language plpgsql stable security definer set search_path = public, extensions as $$
begin
  if _role() not in ('super_admin', 'admin', 'teacher', 'accountant') then raise exception 'NOT_ALLOWED: sign in first'; end if;
  return jsonb_build_object('current', _p_year(null), 'years', coalesce((select jsonb_agg(jsonb_build_object('id', y.id, 'name', y.name, 'active', y.is_active,
    'terms', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name) order by t.term_number) from _terms t where t.year_id = y.id), '[]'::jsonb)) order by y.start_date desc) from _years y), '[]'::jsonb));
end $$;
grant execute on function _years_list() to anon, authenticated;

-- ───────────── exports (CSV is built in the browser from these rows)
create or replace function _export_data(p_kind text, p_year bigint default null, p_term bigint default null) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare y bigint := _p_year(p_year); r text := _role(); cols jsonb; rws jsonb; ttl text; cap int := 50000;
begin
  if r not in ('super_admin', 'admin', 'accountant') then raise exception 'NOT_ALLOWED: exports are for administrators and the finance office'; end if;
  if r = 'accountant' and p_kind not in ('fees', 'payments', 'balances') then raise exception 'NOT_ALLOWED: the finance office can export fees, payments and balances only'; end if;
  if p_kind = 'students' then
    ttl := 'Learners'; cols := '["Code","Last name","First name","Gender","Date of birth","Status","Class","SDMS code","Guardian","Guardian phone","Address"]'::jsonb;
    select coalesce(jsonb_agg(jsonb_build_array(s.student_code, s.last_name, s.first_name, s.gender, s.date_of_birth, s.status, (select _p_class_name(e.class_id, e.year_id) from _enrollments e where e.student_id = s.id and e.year_id = y order by e.id desc limit 1),
        s.sdms_code, (select g.last_name || ' ' || g.first_name from _student_guardians sg join _guardians g on g.id = sg.guardian_id where sg.student_id = s.id order by sg.is_primary desc nulls last limit 1),
        (select g.phone from _student_guardians sg join _guardians g on g.id = sg.guardian_id where sg.student_id = s.id order by sg.is_primary desc nulls last limit 1), s.address) order by s.last_name, s.first_name), '[]'::jsonb)
      into rws from (select * from _students limit cap) s;
  elsif p_kind = 'guardians' then
    ttl := 'Guardians'; cols := case when r = 'super_admin' then '["Family","Last name","First name","Relation","Phone","Phone 2","Email","Occupation","National ID","Learners"]' else '["Family","Last name","First name","Relation","Phone","Phone 2","Email","Occupation","Learners"]' end::jsonb;
    select coalesce(jsonb_agg(case when r = 'super_admin' then jsonb_build_array(f.name, g.last_name, g.first_name, x.relation, g.phone, g.phone2, g.email, g.occupation, g.national_id, x.kids)
        else jsonb_build_array(f.name, g.last_name, g.first_name, x.relation, g.phone, g.phone2, g.email, g.occupation, x.kids) end order by g.last_name, g.first_name), '[]'::jsonb) into rws
      from _guardians g left join _families f on f.id = g.family_id
      left join lateral (select string_agg(distinct sg.relation, ', ') relation, string_agg(s.last_name || ' ' || s.first_name, '; ' order by s.last_name) kids from _student_guardians sg join _students s on s.id = sg.student_id where sg.guardian_id = g.id) x on true where g.is_active;
  elsif p_kind = 'marks' then
    ttl := 'Marks'; cols := '["Class","Term","Subject","Assessment","Type","Out of","Date","Code","Learner","Mark","Status"]'::jsonb;
    select coalesce(jsonb_agg(jsonb_build_array(_p_class_name(a.class_id, a.year_id), t.name, sb.name, a.title, ty.name, a.max_score, a.held_on, s.student_code, s.last_name || ' ' || s.first_name, m.score, m.status) order by a.class_id, t.term_number, sb.name, a.held_on, s.last_name), '[]'::jsonb) into rws
      from _marks m join _assessments a on a.id = m.assessment_id join _students s on s.id = m.student_id join _subjects sb on sb.id = a.subject_id left join _terms t on t.id = a.term_id left join _assessment_types ty on ty.id = a.type_id
      where a.year_id = y and (p_term is null or a.term_id = p_term) limit cap;
  elsif p_kind = 'attendance' then
    ttl := 'Attendance'; cols := '["Date","Class","Code","Learner","Status","Reason"]'::jsonb;
    select coalesce(jsonb_agg(jsonb_build_array(a.on_date, _p_class_name(a.class_id, a.year_id), s.student_code, s.last_name || ' ' || s.first_name, a.status, a.reason) order by a.on_date, a.class_id, s.last_name), '[]'::jsonb) into rws
      from _attendance a join _students s on s.id = a.student_id where a.year_id = y and (p_term is null or a.term_id = p_term) limit cap;
  elsif p_kind = 'fees' then
    ttl := 'Fees'; cols := '["Code","Learner","Class","Fee","Term","Amount","Waived","Paid","Still due","Due date","Status"]'::jsonb;
    select coalesce(jsonb_agg(jsonb_build_array(s.student_code, s.last_name || ' ' || s.first_name, (select _p_class_name(e.class_id, e.year_id) from _enrollments e where e.student_id = s.id and e.year_id = f.year_id order by e.id desc limit 1),
        ft.name, t.name, f.amount, f.waived_amount, f.amount - f.waived_amount - _fee_net_due(f.id), _fee_net_due(f.id), f.due_date, f.status) order by s.last_name, s.first_name, f.due_date), '[]'::jsonb) into rws
      from _fees f join _students s on s.id = f.student_id join _fee_types ft on ft.id = f.fee_type_id left join _terms t on t.id = f.term_id where f.year_id = y and (p_term is null or f.term_id = p_term) limit cap;
  elsif p_kind = 'payments' then
    ttl := 'Payments'; cols := '["Receipt","Date","Code","Learner","Class","Method","Reference","Amount","Status","Recorded by"]'::jsonb;
    select coalesce(jsonb_agg(jsonb_build_array(case when p.kind = 'carried_over' then 'Carried over' else p.receipt_no end, p.paid_on, s.student_code, s.last_name || ' ' || s.first_name,
        (select _p_class_name(e.class_id, e.year_id) from _enrollments e where e.student_id = s.id and e.year_id = p.year_id order by e.id desc limit 1), p.method, p.reference, p.amount, p.status, coalesce((select name from _users where id = p.recorded_by), p.received_by)) order by p.paid_on, p.id), '[]'::jsonb) into rws
      from _payments p join _students s on s.id = p.student_id where p.year_id = y limit cap;
  elsif p_kind = 'balances' then
    ttl := 'Balances'; cols := '["Code","Learner","Class","Billed","Paid","Still due","Guardian","Guardian phone"]'::jsonb;
    select coalesce(jsonb_agg(jsonb_build_array(b.code, b.name, b.cls, b.billed, b.billed - b.due, b.due, b.guardian, b.phone) order by b.name), '[]'::jsonb) into rws from (
      select s.student_code code, s.last_name || ' ' || s.first_name as name, (select _p_class_name(e.class_id, e.year_id) from _enrollments e where e.student_id = s.id and e.year_id = y order by e.id desc limit 1) cls,
        sum(f.amount - f.waived_amount) billed, sum(_fee_net_due(f.id)) due,
        (select g.last_name || ' ' || g.first_name from _student_guardians sg join _guardians g on g.id = sg.guardian_id where sg.student_id = s.id order by sg.is_primary desc nulls last limit 1) guardian,
        (select g.phone from _student_guardians sg join _guardians g on g.id = sg.guardian_id where sg.student_id = s.id order by sg.is_primary desc nulls last limit 1) phone
      from _fees f join _students s on s.id = f.student_id where f.year_id = y and f.status = 'active' and (p_term is null or f.term_id = p_term) group by s.id) b;
  else raise exception 'BAD_INPUT: unknown export'; end if;
  insert into _audit_log (user_id, role, action, entity, detail) values (_caller_id(), r, 'export', p_kind, jsonb_build_object('year_id', y, 'term_id', p_term, 'rows', jsonb_array_length(rws)));
  return jsonb_build_object('title', ttl, 'year', (select name from _years where id = y), 'columns', cols, 'rows', rws);
end $$;

-- ───────────── student import (CSV parsed in the browser, checked and saved here)
create or replace function _imp_row(p_row jsonb, p_year bigint) returns jsonb language plpgsql stable security definer set search_path = public, extensions as $$
declare fn text := btrim(coalesce(p_row ->> 'first_name', '')); ln text := btrim(coalesce(p_row ->> 'last_name', '')); g text := upper(btrim(coalesce(p_row ->> 'gender', '')));
  d text := btrim(coalesce(p_row ->> 'date_of_birth', '')); dob date; cn text := btrim(coalesce(p_row ->> 'class', '')); cid bigint; msg text[] := '{}'; dup boolean := false;
  gf text := btrim(coalesce(p_row ->> 'guardian_first_name', '')); gl text := btrim(coalesce(p_row ->> 'guardian_last_name', '')); gp text := btrim(coalesce(p_row ->> 'guardian_phone', ''));
begin
  if fn = '' then msg := array_append(msg, 'first name is missing'); end if;
  if ln = '' then msg := array_append(msg, 'last name is missing'); end if;
  g := case when g in ('F', 'FEMALE', 'GIRL', 'FILLE') then 'F' when g in ('M', 'MALE', 'BOY', 'GARÇON', 'GARCON') then 'M' else null end;
  if g is null then msg := array_append(msg, 'gender must be M or F'); end if;
  begin
    if d ~ '^\d{4}-\d{1,2}-\d{1,2}$' then dob := d::date; elsif d ~ '^\d{1,2}/\d{1,2}/\d{4}$' then dob := to_date(d, 'DD/MM/YYYY'); end if;
  exception when others then dob := null; end;
  if dob is null then msg := array_append(msg, 'date of birth must look like 2016-03-04'); elsif dob > current_date or dob < date '1985-01-01' then msg := array_append(msg, 'check the date of birth'); end if;
  select cy.class_id into cid from _class_years cy where cy.year_id = p_year and lower(_p_class_name(cy.class_id, p_year)) = lower(cn) limit 1;
  if cid is null then msg := array_append(msg, 'class "' || cn || '" does not exist this year'); end if;
  if gp <> '' and gp !~ '^[0-9+ ()-]{7,20}$' then msg := array_append(msg, 'guardian phone looks wrong'); end if;
  if fn <> '' and ln <> '' and dob is not null and exists (select 1 from _students s where lower(s.first_name) = lower(fn) and lower(s.last_name) = lower(ln) and s.date_of_birth = dob) then dup := true; end if;
  return jsonb_build_object('ok', cardinality(msg) = 0 and not dup, 'dup', dup, 'message', case when dup then 'already exists (same name and date of birth)' else array_to_string(msg, '; ') end,
    'payload', jsonb_build_object('first_name', fn, 'last_name', ln, 'gender', g, 'date_of_birth', dob, 'class_id', cid, 'year_id', p_year, 'address', nullif(btrim(coalesce(p_row ->> 'address', '')), ''),
      'guardians', case when gf <> '' or gl <> '' or gp <> '' then jsonb_build_array(jsonb_build_object('first_name', coalesce(nullif(gf, ''), '-'), 'last_name', coalesce(nullif(gl, ''), ln), 'phone', nullif(gp, ''),
        'relation', coalesce(nullif(btrim(coalesce(p_row ->> 'guardian_relation', '')), ''), 'Guardian'), 'is_primary', true)) else '[]'::jsonb end));
end $$;
revoke all on function _imp_row(jsonb, bigint) from public, anon, authenticated;

create or replace function _import_check(p_rows jsonb, p_year bigint default null) returns jsonb language plpgsql stable security definer set search_path = public, extensions as $$
declare y bigint := _p_year(p_year); i int := 0; r jsonb; res jsonb[] := '{}'; seen text[] := '{}'; k text; x jsonb;
begin
  if _role() <> 'super_admin' then raise exception 'NOT_ALLOWED: only the super administrator imports learners'; end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 then raise exception 'BAD_INPUT: the file has no rows'; end if;
  if jsonb_array_length(p_rows) > 500 then raise exception 'BAD_INPUT: import at most 500 learners at a time'; end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    i := i + 1; x := _imp_row(r, y); k := lower((x -> 'payload' ->> 'first_name') || '|' || (x -> 'payload' ->> 'last_name') || '|' || coalesce(x -> 'payload' ->> 'date_of_birth', ''));
    if (x ->> 'ok')::boolean and k = any(seen) then x := x || jsonb_build_object('ok', false, 'dup', true, 'message', 'appears twice in this file'); end if;
    seen := seen || k;
    res := res || jsonb_build_object('line', i, 'name', btrim((r ->> 'last_name') || ' ' || (r ->> 'first_name')), 'ok', x -> 'ok', 'dup', x -> 'dup', 'message', x ->> 'message');
  end loop;
  return jsonb_build_object('year', (select name from _years where id = y), 'rows', to_jsonb(res),
    'ok', (select count(*) from jsonb_array_elements(to_jsonb(res)) e where (e ->> 'ok')::boolean), 'total', i);
end $$;

create or replace function _import_commit(p_rows jsonb, p_year bigint default null) returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare y bigint := _p_year(p_year); i int := 0; r jsonb; x jsonb; made int := 0; skipped int := 0; errs jsonb[] := '{}'; seen text[] := '{}'; k text;
begin
  if _role() <> 'super_admin' then raise exception 'NOT_ALLOWED: only the super administrator imports learners'; end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 then raise exception 'BAD_INPUT: the file has no rows'; end if;
  if jsonb_array_length(p_rows) > 500 then raise exception 'BAD_INPUT: import at most 500 learners at a time'; end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    i := i + 1; x := _imp_row(r, y); k := lower((x -> 'payload' ->> 'first_name') || '|' || (x -> 'payload' ->> 'last_name') || '|' || coalesce(x -> 'payload' ->> 'date_of_birth', ''));
    if not (x ->> 'ok')::boolean or k = any(seen) then skipped := skipped + 1; errs := errs || jsonb_build_object('line', i, 'message', coalesce(nullif(x ->> 'message', ''), 'appears twice in this file')); continue; end if;
    seen := seen || k;
    begin perform _student_save(null, x -> 'payload'); made := made + 1;
    exception when others then skipped := skipped + 1; errs := errs || jsonb_build_object('line', i, 'message', regexp_replace(sqlerrm, '^[A-Z_]+: ', '')); end;
  end loop;
  insert into _audit_log (user_id, role, action, entity, detail) values (_caller_id(), 'super_admin', 'import', 'students', jsonb_build_object('created', made, 'skipped', skipped, 'year_id', y));
  return jsonb_build_object('created', made, 'skipped', skipped, 'errors', to_jsonb(errs));
end $$;

-- ───────────── backup snapshot (downloaded as one file; there is no restore button on purpose)
create table if not exists _backup_runs (
  id bigint generated always as identity primary key, at timestamptz not null default now(), user_id bigint references _users(id),
  tables int not null, rows bigint not null, note text);
alter table _backup_runs enable row level security; revoke all on _backup_runs from anon, authenticated; revoke all on sequence _backup_runs_id_seq from anon, authenticated;

create or replace function _backup_whitelist() returns text[] language sql stable security definer set search_path = public, extensions as $$
  select coalesce(array_agg(tablename order by tablename), '{}') from pg_tables where schemaname = 'public' and tablename like E'\\_%' and tablename !~* '(session|passw|passkey|challenge|device|secret|token|backup_runs)'
$$;
revoke all on function _backup_whitelist() from public, anon, authenticated;

create or replace function _backup_counts() returns jsonb language plpgsql stable security definer set search_path = public, extensions as $$
declare t text; c jsonb := '{}'::jsonb; n bigint;
begin
  if _role() <> 'super_admin' then raise exception 'NOT_ALLOWED: only the super administrator makes backups'; end if;
  foreach t in array _backup_whitelist() loop execute format('select count(*) from %I', t) into n; c := c || jsonb_build_object(t, n); end loop;
  return jsonb_build_object('counts', c, 'runs', coalesce((select jsonb_agg(jsonb_build_object('at', b.at, 'by', (select name from _users where id = b.user_id), 'tables', b.tables, 'rows', b.rows, 'note', b.note) order by b.at desc) from (select * from _backup_runs order by at desc limit 10) b), '[]'::jsonb));
end $$;

create or replace function _backup_page(p_table text, p_offset int, p_limit int default 2000) returns jsonb language plpgsql stable security definer set search_path = public, extensions as $$
declare r jsonb;
begin
  if _role() <> 'super_admin' then raise exception 'NOT_ALLOWED: only the super administrator makes backups'; end if;
  if not (p_table = any(_backup_whitelist())) then raise exception 'BAD_INPUT: unknown table'; end if;
  execute format('select coalesce(jsonb_agg(to_jsonb(t)), ''[]''::jsonb) from (select * from %I order by ctid offset %s limit %s) t', p_table, greatest(coalesce(p_offset, 0), 0), greatest(least(coalesce(p_limit, 2000), 5000), 1)) into r;
  return r;
end $$;

create or replace function _backup_log(p_tables int, p_rows bigint, p_note text default null) returns boolean language plpgsql security definer set search_path = public, extensions as $$
begin
  if _role() <> 'super_admin' then raise exception 'NOT_ALLOWED: only the super administrator makes backups'; end if;
  insert into _backup_runs (user_id, tables, rows, note) values (_caller_id(), p_tables, p_rows, nullif(btrim(coalesce(p_note, '')), ''));
  insert into _audit_log (user_id, role, action, entity, detail) values (_caller_id(), 'super_admin', 'backup', 'snapshot', jsonb_build_object('tables', p_tables, 'rows', p_rows)); return true;
end $$;

-- ───────────── interface control (which pages each role may open)
create or replace function _flags_get() returns jsonb language plpgsql stable security definer set search_path = public, extensions as $$
begin
  if _role() <> 'super_admin' then raise exception 'NOT_ALLOWED: only the super administrator changes the interface'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('key', key, 'role', role, 'enabled', enabled)) from _feature_flags), '[]'::jsonb);
end $$;
create or replace function _flag_set(p_key text, p_role text, p_enabled boolean) returns boolean language plpgsql security definer set search_path = public, extensions as $$
begin
  if _role() <> 'super_admin' then raise exception 'NOT_ALLOWED: only the super administrator changes the interface'; end if;
  if p_role not in ('admin', 'teacher', 'accountant') then raise exception 'BAD_INPUT: the super administrator can never be locked out'; end if;
  if coalesce(p_key, '') !~ '^[a-z0-9][a-z0-9.-]{1,60}$' then raise exception 'BAD_INPUT: unknown page'; end if;
  if p_enabled is null then delete from _feature_flags where key = p_key and role = p_role;
  else insert into _feature_flags (key, role, enabled, updated_by, updated_at) values (p_key, p_role, p_enabled, _caller_id(), now()) on conflict (key, role) do update set enabled = p_enabled, updated_by = _caller_id(), updated_at = now(); end if;
  insert into _audit_log (user_id, role, action, entity, entity_id, detail) values (_caller_id(), 'super_admin', 'interface_changed', 'flag', p_key, jsonb_build_object('role', p_role, 'enabled', p_enabled)); return true;
end $$;
create or replace function _flags_reset(p_role text default null) returns int language plpgsql security definer set search_path = public, extensions as $$
declare n int;
begin
  if _role() <> 'super_admin' then raise exception 'NOT_ALLOWED: only the super administrator changes the interface'; end if;
  delete from _feature_flags where p_role is null or role = p_role; get diagnostics n = row_count;
  insert into _audit_log (user_id, role, action, entity, detail) values (_caller_id(), 'super_admin', 'interface_changed', 'flag', jsonb_build_object('reset', coalesce(p_role, 'all'), 'removed', n));
  return n;
end $$;

-- ───────────── system logs
create or replace function _logs_list(p_from date default null, p_to date default null, p_user bigint default null, p_action text default null, p_entity text default null, p_q text default null, p_limit int default 50, p_offset int default 0) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare lim int := greatest(least(coalesce(p_limit, 50), 200), 1); q text := nullif(btrim(coalesce(p_q, '')), '');
begin
  if _role() not in ('super_admin', 'admin') then raise exception 'NOT_ALLOWED: the log is for administrators'; end if;
  return jsonb_build_object(
    'total', (select count(*) from _audit_log a where (p_from is null or a.at >= p_from) and (p_to is null or a.at < p_to + 1) and (p_user is null or a.user_id = p_user) and (p_action is null or a.action = p_action)
              and (p_entity is null or a.entity = p_entity) and (q is null or a.detail::text ilike '%' || q || '%' or a.entity_id ilike '%' || q || '%')),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('id', z.id, 'at', z.at, 'user', z.uname, 'role', z.role, 'action', z.action, 'entity', z.entity, 'entity_id', z.entity_id, 'detail', z.detail) order by z.at desc, z.id desc)
      from (select a.*, (select name from _users u where u.id = a.user_id) uname from _audit_log a where (p_from is null or a.at >= p_from) and (p_to is null or a.at < p_to + 1) and (p_user is null or a.user_id = p_user) and (p_action is null or a.action = p_action)
              and (p_entity is null or a.entity = p_entity) and (q is null or a.detail::text ilike '%' || q || '%' or a.entity_id ilike '%' || q || '%') order by a.at desc, a.id desc limit lim offset greatest(coalesce(p_offset, 0), 0)) z), '[]'::jsonb),
    'actions', (select coalesce(jsonb_agg(distinct action order by action), '[]'::jsonb) from _audit_log),
    'entities', (select coalesce(jsonb_agg(distinct entity order by entity), '[]'::jsonb) from _audit_log where entity is not null),
    'users', (select coalesce(jsonb_agg(jsonb_build_object('id', u.id, 'name', u.name) order by u.name), '[]'::jsonb) from _users u where exists (select 1 from _audit_log a where a.user_id = u.id)));
end $$;

-- ───────────── transcript: the yearly results of one learner across all years
create or replace function _transcript(p_student bigint) returns jsonb language plpgsql stable security definer set search_path = public, extensions as $$
declare s record; yr record; reg jsonb; l jsonb; yrs jsonb[] := '{}';
begin
  if _role() not in ('super_admin', 'admin') then raise exception 'NOT_ALLOWED: transcripts are for administrators'; end if;
  select st.id, st.student_code, st.first_name, st.last_name, st.gender, st.date_of_birth, st.status into s from _students st where st.id = p_student;
  if not found then raise exception 'NOT_FOUND: learner not found'; end if;
  for yr in select distinct on (e.year_id) e.year_id, e.class_id, y.name, y.start_date from _enrollments e join _years y on y.id = e.year_id where e.student_id = p_student order by e.year_id, e.id desc loop
    begin reg := _register(yr.year_id, yr.class_id, 'annual', null); exception when others then reg := null; end;
    if reg is null then continue; end if;
    select x into l from jsonb_array_elements(reg -> 'learners') x where (x ->> 'student_id')::bigint = p_student limit 1;
    if l is null or l ->> 'pct' is null then continue; end if;
    yrs := yrs || jsonb_build_object('year', yr.name, 'start', yr.start_date, 'class', _p_class_name(yr.class_id, yr.year_id), 'total', l -> 'total', 'max', l -> 'max', 'pct', l -> 'pct', 'grade', l -> 'grade', 'rank', l -> 'rank', 'size', l -> 'class_size',
      'terms', l -> 'terms', 'subjects', coalesce((select jsonb_agg(jsonb_build_object('name', sb ->> 'name', 'pct', l -> 'cells' -> (sb ->> 'id') -> 'annual' -> 'pct') order by ord) from jsonb_array_elements(reg -> 'subjects') with ordinality t(sb, ord) where l -> 'cells' -> (sb ->> 'id') is not null), '[]'::jsonb));
  end loop;
  return jsonb_build_object('student', jsonb_build_object('id', s.id, 'code', s.student_code, 'name', upper(s.last_name) || ' ' || s.first_name, 'gender', s.gender, 'dob', s.date_of_birth, 'status', s.status),
    'years', (select coalesce(jsonb_agg(y order by y ->> 'start'), '[]'::jsonb) from unnest(yrs) y));
end $$;

grant execute on function _export_data(text, bigint, bigint), _import_check(jsonb, bigint), _import_commit(jsonb, bigint), _backup_counts(), _backup_page(text, int, int), _backup_log(int, bigint, text),
  _flags_get(), _flag_set(text, text, boolean), _flags_reset(text), _logs_list(date, date, bigint, text, text, text, int, int), _transcript(bigint) to anon, authenticated;

commit;
notify pgrst, 'reload schema';
select 'ok: 039_data_tools' as result;
