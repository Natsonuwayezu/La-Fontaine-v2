-- 010_users_roles_devices.sql
-- Stage 2: Users & roles, several roles per person, and the "Add another device" feature.
-- Run after 009. TEST database only. Safe to run more than once.
--   * One person = one row in _users. The roles that person holds are rows in _user_roles; _users.role stays
--     the main role. Which role a session has is decided by HOW the person signs in (Administrator button,
--     Teacher button, Accountant button), so nothing else in the database needed to change.
--   * Accounts are created and changed only by checked functions, never by writing the table directly.
--   * Devices (fingerprint / face): up to 3 per person, listed, removable, and a new one is added with a
--     one-time code (10 minutes) made on a device that is already confirmed.

-- ───────── 1. roles a person holds ─────────
create table if not exists _user_roles (
  user_id bigint not null references _users(id) on delete cascade,
  role    text   not null check (role in ('super_admin','admin','teacher','accountant')),
  primary key (user_id, role)
);
insert into _user_roles (user_id, role) select id, role from _users on conflict do nothing;

create or replace function _sync_main_role() returns trigger language plpgsql security definer set search_path = public as $$
begin insert into _user_roles (user_id, role) values (NEW.id, NEW.role) on conflict do nothing; return NEW; end $$;
drop trigger if exists _users_main_role on _users;
create trigger _users_main_role after insert or update of role on _users for each row execute function _sync_main_role();

alter table _user_roles enable row level security;
drop policy if exists p_roles_read on _user_roles;
create policy p_roles_read on _user_roles for select to anon, authenticated using (_is_admin() or user_id = _caller_id());
revoke all on _user_roles from anon, authenticated;
grant select on _user_roles to anon, authenticated;

-- usernames: one person, one username (checked only if the existing data has no clashes)
do $$ begin
  if not exists (select 1 from _users group by lower(username) having count(*) > 1) then
    create unique index if not exists _users_username_unique on _users (lower(username));
  else raise notice 'Two accounts share a username, so the unique-username rule was not added. Fix them and run this file again.'; end if;
end $$;

-- accounts are changed by the functions below, not by writing the table
revoke insert, update, delete on _users from anon, authenticated;

-- ───────── 2. sign in (same as 006, but looks at all the roles a person holds) ─────────
create or replace function _login(p_role text, p_username text, p_password text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  u _users%rowtype; h text; v_who text; v_tok text; v_matches int := 0; r record; v_needs boolean; v_role text;
begin
  if p_role not in ('administrator','teacher','accountant') then
    return jsonb_build_object('ok', false, 'error', 'Choose how you sign in.');
  end if;
  v_who := case when p_role = 'administrator' then 'administrator' else lower(coalesce(trim(p_username), '')) end;
  if v_who = '' or coalesce(p_password, '') = '' then
    return jsonb_build_object('ok', false, 'error', 'Enter your details to continue.');
  end if;
  if (select count(*) from _login_attempts where who = v_who and at > now() - interval '15 minutes') >= 8 then
    return jsonb_build_object('ok', false, 'code', 'locked', 'error', 'Too many attempts. Please wait 15 minutes and try again.');
  end if;

  if p_role = 'administrator' then
    for r in select us.id, pw.password_hash from _users us join _passwords pw on pw.user_id = us.id
              where us.is_active and exists (select 1 from _user_roles ur where ur.user_id = us.id and ur.role in ('admin','super_admin')) loop
      if crypt(p_password, r.password_hash) = r.password_hash then
        v_matches := v_matches + 1; select * into u from _users where id = r.id;
      end if;
    end loop;
    if v_matches > 1 then
      return jsonb_build_object('ok', false, 'code', 'ambiguous', 'error', 'This password is shared by more than one account. Ask the system owner to change it.');
    end if;
    if v_matches = 0 then insert into _login_attempts (who) values (v_who); return jsonb_build_object('ok', false, 'error', 'Incorrect password.'); end if;
    v_role := case when exists (select 1 from _user_roles where user_id = u.id and role = 'super_admin') then 'super_admin' else 'admin' end;
  else
    select us.* into u from _users us
     where lower(us.username) = lower(trim(p_username)) and us.is_active
       and exists (select 1 from _user_roles ur where ur.user_id = us.id and ur.role = p_role) limit 1;
    if not found then insert into _login_attempts (who) values (v_who); return jsonb_build_object('ok', false, 'error', 'Incorrect username or password.'); end if;
    select password_hash into h from _passwords where user_id = u.id;
    if h is null or crypt(p_password, h) <> h then insert into _login_attempts (who) values (v_who); return jsonb_build_object('ok', false, 'error', 'Incorrect username or password.'); end if;
    v_role := p_role;
  end if;

  delete from _login_attempts where who = v_who;
  delete from _sessions where expires_at < now();
  update _users set last_login = now() where id = u.id;
  v_tok := encode(gen_random_bytes(32), 'hex');
  v_needs := (v_role = 'super_admin');
  insert into _sessions (token_hash, user_id, role, mfa_ok, expires_at)
  values (encode(digest(v_tok, 'sha256'), 'hex'), u.id, v_role, not v_needs, now() + interval '12 hours');
  insert into _audit_log (user_id, role, action) values (u.id, v_role, 'login');
  return jsonb_build_object('ok', true, 'token', v_tok, 'needs_mfa', v_needs,
    'user', jsonb_build_object('id', u.id, 'name', u.name, 'username', u.username, 'role', v_role, 'email', u.email));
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
    'user', jsonb_build_object('id', u.id, 'name', u.name, 'username', u.username, 'role', s.role, 'email', u.email,
      'roles', (select coalesce(jsonb_agg(role order by role), '[]'::jsonb) from _user_roles where user_id = u.id)));
end $$;

-- ───────── 3. accounts ─────────
create or replace function _temp_password() returns text language plpgsql volatile security definer set search_path = public, extensions as $$
declare a text := 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'; b bytea := gen_random_bytes(10); s text := ''; i int;
begin for i in 0..9 loop s := s || substr(a, (get_byte(b, i) % length(a)) + 1, 1); end loop; return s; end $$;
revoke execute on function _temp_password() from anon, authenticated;

create or replace function _save_user(p_id bigint, p_name text, p_username text, p_email text, p_phone text, p_department text,
                                      p_roles text[], p_primary text, p_active boolean)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_user text := lower(trim(coalesce(p_username, ''))); v_id bigint := p_id; v_temp text; r text; old _users; v_was_super boolean;
begin
  if not _is_super() then return _err('Only the super administrator can manage accounts.'); end if;
  if length(trim(coalesce(p_name, ''))) < 2 then return _err('Write the full name.'); end if;
  if v_user !~ '^[a-z0-9._-]{3,30}$' then return _err('The username needs 3 to 30 letters, numbers, dots, dashes or underscores, with no spaces.'); end if;
  if coalesce(trim(p_email), '') <> '' and trim(p_email) !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then return _err('That email address does not look right.'); end if;
  if p_roles is null or array_length(p_roles, 1) is null then return _err('Choose at least one role.'); end if;
  foreach r in array p_roles loop
    if r not in ('super_admin','admin','teacher','accountant') then return _err('Unknown role: ' || r); end if;
  end loop;
  if p_primary is null or not (p_primary = any (p_roles)) then return _err('The main role must be one of the chosen roles.'); end if;
  if exists (select 1 from _users where lower(username) = v_user and id is distinct from p_id) then return _err('That username is already used by someone else.'); end if;
  if coalesce(trim(p_email), '') <> '' and exists (select 1 from _users where lower(email) = lower(trim(p_email)) and id is distinct from p_id) then
    return _err('That email address belongs to another account.'); end if;

  if p_id is null then
    insert into _users (name, username, email, phone, department, role, is_active)
      values (trim(p_name), v_user, nullif(trim(p_email), ''), nullif(trim(p_phone), ''), nullif(trim(p_department), ''), p_primary, coalesce(p_active, true)) returning id into v_id;
    v_temp := _temp_password();
    insert into _passwords (user_id, password_hash) values (v_id, crypt(v_temp, gen_salt('bf', 10)));
  else
    select * into old from _users where id = p_id;
    if old.id is null then return _err('That account no longer exists.'); end if;
    v_was_super := exists (select 1 from _user_roles where user_id = p_id and role = 'super_admin') and old.is_active;
    if p_id = _caller_id() and (not ('super_admin' = any (p_roles)) or not coalesce(p_active, true)) then
      return _err('You cannot remove your own super administrator role or deactivate your own account.'); end if;
    if v_was_super and (not ('super_admin' = any (p_roles)) or not coalesce(p_active, true))
       and not exists (select 1 from _users u join _user_roles ur on ur.user_id = u.id and ur.role = 'super_admin' where u.is_active and u.id <> p_id) then
      return _err('There must always be one active super administrator.'); end if;
    update _users set name = trim(p_name), username = v_user, email = nullif(trim(p_email), ''), phone = nullif(trim(p_phone), ''),
      department = nullif(trim(p_department), ''), role = p_primary, is_active = coalesce(p_active, true), updated_at = now() where id = p_id;
    delete from _user_roles where user_id = p_id and not (role = any (p_roles));
    if not coalesce(p_active, true) then delete from _sessions where user_id = p_id; end if;
  end if;
  insert into _user_roles (user_id, role) select v_id, unnest(p_roles) on conflict do nothing;
  insert into _audit_log (user_id, role, action, entity, entity_id, detail)
    values (_caller_id(), _role(), case when p_id is null then 'user_created' else 'user_updated' end, '_users', v_id::text,
            jsonb_build_object('username', v_user, 'roles', p_roles, 'main_role', p_primary, 'active', coalesce(p_active, true)));
  return jsonb_build_object('ok', true, 'id', v_id) || case when v_temp is not null then jsonb_build_object('temp_password', v_temp) else '{}'::jsonb end;
end $$;

create or replace function _reset_password(p_user bigint) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v_temp text := _temp_password();
begin
  if not _is_super() then return _err('Only the super administrator can reset a password.'); end if;
  if not exists (select 1 from _users where id = p_user) then return _err('That account no longer exists.'); end if;
  insert into _passwords (user_id, password_hash) values (p_user, crypt(v_temp, gen_salt('bf', 10)))
    on conflict (user_id) do update set password_hash = excluded.password_hash, updated_at = now();
  delete from _sessions where user_id = p_user and user_id <> _caller_id();      -- signs them out everywhere
  insert into _audit_log (user_id, role, action, entity, entity_id) values (_caller_id(), _role(), 'password_reset', '_users', p_user::text);
  return jsonb_build_object('ok', true, 'temp_password', v_temp);
end $$;

-- ───────── 4. devices (fingerprint / face) ─────────
create table if not exists _device_codes (
  id         bigint generated always as identity primary key,
  user_id    bigint not null references _users(id) on delete cascade,
  code_hash  text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at    timestamptz
);
create index if not exists _device_codes_user on _device_codes (user_id, expires_at);
alter table _device_codes enable row level security;
revoke all on _device_codes from anon, authenticated;

create or replace function _device_count(p_user bigint) returns int language sql stable security definer set search_path = public as
$$ select count(*)::int from _passkeys where user_id = p_user $$;
revoke execute on function _device_count(bigint) from anon, authenticated;

-- make a one-time code on a device that is already confirmed
create or replace function _create_device_code() returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare a text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; b bytea := gen_random_bytes(8); s text := ''; i int; v_exp timestamptz := now() + interval '10 minutes';
begin
  if not _is_super() then return _err('Only the super administrator uses devices.'); end if;
  if _device_count(_caller_id()) >= 3 then return _err('You already have 3 devices. Remove one before adding another.'); end if;
  for i in 0..7 loop s := s || substr(a, (get_byte(b, i) % length(a)) + 1, 1); end loop;
  delete from _device_codes where user_id = _caller_id() and used_at is null;             -- only the newest code works
  insert into _device_codes (user_id, code_hash, expires_at) values (_caller_id(), encode(digest(s, 'sha256'), 'hex'), v_exp);
  insert into _audit_log (user_id, role, action, entity, entity_id) values (_caller_id(), _role(), 'device_code_created', '_users', _caller_id()::text);
  return jsonb_build_object('ok', true, 'code', substr(s, 1, 4) || '-' || substr(s, 5, 4), 'expires_at', v_exp);
end $$;

create or replace function _list_devices(p_user bigint default null) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare v_user bigint := coalesce(p_user, _caller_id());
begin
  if _caller_id() is null or not (v_user = _caller_id() or _is_super()) then return '[]'::jsonb; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', credential_id, 'site', rp_id, 'added', created_at, 'last_used', last_used, 'kinds', transports) order by created_at), '[]'::jsonb)
            from _passkeys where user_id = v_user);
end $$;

create or replace function _remove_device(p_credential text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare k _passkeys;
begin
  if not _is_super() then return _err('Only the super administrator can remove devices.'); end if;
  select * into k from _passkeys where credential_id = p_credential;
  if k.credential_id is null then return _err('That device is already gone.'); end if;
  if not exists (select 1 from _passkeys where user_id = k.user_id and rp_id = k.rp_id and credential_id <> k.credential_id) then
    return _err('This is the only device registered on ' || k.rp_id || '. Add another device first, so the account cannot lock itself out.'); end if;
  delete from _passkeys where credential_id = p_credential;
  insert into _audit_log (user_id, role, action, entity, entity_id, detail)
    values (_caller_id(), _role(), 'device_removed', '_users', k.user_id::text, jsonb_build_object('site', k.rp_id));
  return jsonb_build_object('ok', true);
end $$;

grant execute on function _save_user(bigint,text,text,text,text,text,text[],text,boolean), _reset_password(bigint),
  _create_device_code(), _list_devices(bigint), _remove_device(text) to anon, authenticated;
notify pgrst, 'reload schema';
select 'ok: 010_users_roles_devices' as result;
