-- 006_roles_and_policies.sql
-- Stage 0: sign-in functions, session helpers and row-level security policies.
-- Run after 001 and 005. Safe to run more than once. TEST database only.
--
-- How a request is identified: the browser sends the header  x-sms-token  (the session key).
-- Only a hash of that key is stored. A super admin session works only after the
-- fingerprint/face step (mfa_ok = true).

-- ───────── session helpers ─────────
create or replace function _caller_session() returns _sessions
language plpgsql stable security definer set search_path = public, extensions as $$
declare h text; s _sessions;
begin
  begin h := (current_setting('request.headers', true)::jsonb) ->> 'x-sms-token';
  exception when others then return null; end;
  if h is null or h = '' then return null; end if;
  select * into s from _sessions
   where token_hash = encode(digest(h, 'sha256'), 'hex') and expires_at > now() and mfa_ok limit 1;
  return s;
end $$;

create or replace function _caller_id() returns bigint
language sql stable security definer set search_path = public, extensions as
$$ select (_caller_session()).user_id $$;

create or replace function _role() returns text
language sql stable security definer set search_path = public, extensions as
$$ select (_caller_session()).role $$;

create or replace function _is_super() returns boolean
language sql stable security definer set search_path = public, extensions as
$$ select coalesce((_caller_session()).role = 'super_admin', false) $$;

create or replace function _is_admin() returns boolean
language sql stable security definer set search_path = public, extensions as
$$ select coalesce((_caller_session()).role in ('super_admin','admin'), false) $$;

create or replace function _caller_hash() returns text
language plpgsql stable security definer set search_path = public, extensions as $$
declare h text;
begin
  begin h := (current_setting('request.headers', true)::jsonb) ->> 'x-sms-token';
  exception when others then return null; end;
  if h is null or h = '' then return null; end if;
  return encode(digest(h, 'sha256'), 'hex');
end $$;

-- ───────── sign in ─────────
-- p_role: 'administrator' (password only), 'teacher' or 'accountant' (username + password)
create or replace function _login(p_role text, p_username text, p_password text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  u _users%rowtype; h text; v_who text; v_tok text; v_matches int := 0; r record; v_needs boolean;
begin
  if p_role not in ('administrator','teacher','accountant') then
    return jsonb_build_object('ok', false, 'error', 'Choose how you sign in.');
  end if;
  v_who := case when p_role = 'administrator' then 'administrator' else lower(coalesce(trim(p_username), '')) end;
  if v_who = '' or coalesce(p_password, '') = '' then
    return jsonb_build_object('ok', false, 'error', 'Enter your details to continue.');
  end if;
  if (select count(*) from _login_attempts where who = v_who and at > now() - interval '15 minutes') >= 8 then
    return jsonb_build_object('ok', false, 'code', 'locked',
      'error', 'Too many attempts. Please wait 15 minutes and try again.');
  end if;

  if p_role = 'administrator' then
    for r in select us.id, pw.password_hash from _users us join _passwords pw on pw.user_id = us.id
              where us.role in ('admin','super_admin') and us.is_active loop
      if crypt(p_password, r.password_hash) = r.password_hash then
        v_matches := v_matches + 1;
        select * into u from _users where id = r.id;
      end if;
    end loop;
    if v_matches > 1 then
      return jsonb_build_object('ok', false, 'code', 'ambiguous',
        'error', 'This password is shared by more than one account. Ask the system owner to change it.');
    end if;
    if v_matches = 0 then
      insert into _login_attempts (who) values (v_who);
      return jsonb_build_object('ok', false, 'error', 'Incorrect password.');
    end if;
  else
    select * into u from _users
     where lower(username) = lower(trim(p_username)) and role = p_role and is_active limit 1;
    if not found then
      insert into _login_attempts (who) values (v_who);
      return jsonb_build_object('ok', false, 'error', 'Incorrect username or password.');
    end if;
    select password_hash into h from _passwords where user_id = u.id;
    if h is null or crypt(p_password, h) <> h then
      insert into _login_attempts (who) values (v_who);
      return jsonb_build_object('ok', false, 'error', 'Incorrect username or password.');
    end if;
  end if;

  delete from _login_attempts where who = v_who;
  delete from _sessions where expires_at < now();
  update _users set last_login = now() where id = u.id;
  v_tok := encode(gen_random_bytes(32), 'hex');
  v_needs := (u.role = 'super_admin');
  insert into _sessions (token_hash, user_id, role, mfa_ok, expires_at)
  values (encode(digest(v_tok, 'sha256'), 'hex'), u.id, u.role, not v_needs, now() + interval '12 hours');
  insert into _audit_log (user_id, role, action) values (u.id, u.role, 'login');

  return jsonb_build_object('ok', true, 'token', v_tok, 'needs_mfa', v_needs,
    'user', jsonb_build_object('id', u.id, 'name', u.name, 'username', u.username, 'role', u.role, 'email', u.email));
end $$;

create or replace function _whoami() returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare s _sessions; u _users;
begin
  s := _caller_session();
  if s.user_id is null then return jsonb_build_object('ok', false); end if;
  select * into u from _users where id = s.user_id and is_active;
  if not found then return jsonb_build_object('ok', false); end if;
  return jsonb_build_object('ok', true, 'expires_at', s.expires_at,
    'user', jsonb_build_object('id', u.id, 'name', u.name, 'username', u.username, 'role', u.role, 'email', u.email));
end $$;

create or replace function _logout() returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v text;
begin
  v := _caller_hash();
  if v is not null then
    insert into _audit_log (user_id, role, action)
      select user_id, role, 'logout' from _sessions where token_hash = v;
    delete from _sessions where token_hash = v;
  end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function _change_password(p_current text, p_new text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare s _sessions; h text;
begin
  s := _caller_session();
  if s.user_id is null then return jsonb_build_object('ok', false, 'error', 'Please sign in again.'); end if;
  if length(coalesce(p_new, '')) < 8 then
    return jsonb_build_object('ok', false, 'error', 'The new password must have at least 8 characters.');
  end if;
  select password_hash into h from _passwords where user_id = s.user_id;
  if h is null or crypt(coalesce(p_current, ''), h) <> h then
    return jsonb_build_object('ok', false, 'error', 'The current password is not correct.');
  end if;
  update _passwords set password_hash = crypt(p_new, gen_salt('bf', 10)), updated_at = now() where user_id = s.user_id;
  insert into _audit_log (user_id, role, action) values (s.user_id, s.role, 'password_changed');
  return jsonb_build_object('ok', true);
end $$;

-- super admin sets any account's password (used by the Users page later)
create or replace function _set_password(p_user bigint, p_new text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not _is_super() then return jsonb_build_object('ok', false, 'error', 'Not allowed.'); end if;
  if length(coalesce(p_new, '')) < 8 then
    return jsonb_build_object('ok', false, 'error', 'The password must have at least 8 characters.');
  end if;
  insert into _passwords (user_id, password_hash) values (p_user, crypt(p_new, gen_salt('bf', 10)))
  on conflict (user_id) do update set password_hash = excluded.password_hash, updated_at = now();
  insert into _audit_log (user_id, role, action, entity, entity_id)
    values (_caller_id(), _role(), 'password_set', '_users', p_user::text);
  return jsonb_build_object('ok', true);
end $$;

-- ───────── table access (row-level security then decides which rows) ─────────
-- Granted explicitly, because new Supabase projects may not expose new tables to the API by default.
-- Years, terms and class-by-year rows are written only through checked functions (see 007), so they get read access here.
grant select on _years, _terms, _class_years to anon, authenticated;
grant select, insert, update, delete on _settings, _feature_flags, _users, _classes,
      _subjects, _subject_profiles, _grading_scale to anon, authenticated;
grant select on _audit_log to anon, authenticated;

-- ───────── lock down the secret tables ─────────
revoke all on _passwords, _sessions, _login_attempts, _passkeys, _challenges from anon, authenticated;
revoke all on function _login(text,text,text), _logout(), _change_password(text,text), _set_password(bigint,text) from public;
grant execute on function _login(text,text,text), _whoami(), _logout(), _change_password(text,text), _set_password(bigint,text) to anon, authenticated;
grant execute on function _caller_id(), _role(), _is_super(), _is_admin(), _caller_session(), _caller_hash() to anon, authenticated;

-- ───────── policies (the app talks to the database with the public key plus the session header) ─────────
drop policy if exists p_settings_read  on _settings;
drop policy if exists p_settings_write on _settings;
create policy p_settings_read  on _settings for select to anon, authenticated using (is_public or _caller_id() is not null);
create policy p_settings_write on _settings for all    to anon, authenticated using (_is_super()) with check (_is_super());

drop policy if exists p_flags_read  on _feature_flags;
drop policy if exists p_flags_write on _feature_flags;
create policy p_flags_read  on _feature_flags for select to anon, authenticated using (_caller_id() is not null);
create policy p_flags_write on _feature_flags for all    to anon, authenticated using (_is_super()) with check (_is_super());

drop policy if exists p_users_read  on _users;
drop policy if exists p_users_write on _users;
create policy p_users_read  on _users for select to anon, authenticated using (_is_admin() or id = _caller_id());
create policy p_users_write on _users for all    to anon, authenticated using (_is_super()) with check (_is_super());

drop policy if exists p_audit_read on _audit_log;
create policy p_audit_read on _audit_log for select to anon, authenticated using (_is_super());

do $$
declare t text;
begin
  foreach t in array array['_years','_terms','_classes','_class_years','_subjects','_subject_profiles','_grading_scale'] loop
    execute format('drop policy if exists p_read on %I', t);
    execute format('drop policy if exists p_write on %I', t);
    execute format('create policy p_read on %I for select to anon, authenticated using (_caller_id() is not null)', t);
    execute format('create policy p_write on %I for all to anon, authenticated using (_is_super()) with check (_is_super())', t);
  end loop;
end $$;

notify pgrst, 'reload schema';

select 'ok: 006_roles_and_policies' as result,
       (select count(*) from pg_policies where schemaname='public' and tablename like '\_%') as policies;
