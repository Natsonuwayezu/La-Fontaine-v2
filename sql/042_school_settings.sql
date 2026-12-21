-- 042  School settings: the school's name, contacts, report-card footer and a few rules, editable from the page.
-- Run after 006. Safe to run twice. Only the keys listed here can be changed; nothing else in _settings is touched.
begin;
set search_path = public, extensions;

create or replace function _settings_whitelist() returns jsonb language sql immutable as $$
  select '{
    "school_name":{"t":"text","max":80,"req":true},"school_tagline":{"t":"text","max":120},"school_motto":{"t":"text","max":80},"school_location":{"t":"text","max":120},
    "school_phone":{"t":"phone"},"school_email":{"t":"email"},"school_website":{"t":"text","max":120},
    "report_footer_line1":{"t":"text","max":160},"report_footer_line2":{"t":"text","max":80},"report_headmaster":{"t":"text","max":80},"portal_url":{"t":"url"},
    "session_idle_minutes":{"t":"int","min":5,"max":480},
    "allow_edit_completed_terms":{"t":"bool"},"auto_lock_marks":{"t":"bool"},
    "sibling_discount_enabled":{"t":"bool"},"sibling_discount_type":{"t":"enum","values":["fixed","percent"]},"sibling_discount_amount":{"t":"num","min":0,"max":1000000}
  }'::jsonb
$$;
revoke all on function _settings_whitelist() from public, anon, authenticated;

create or replace function _settings_load() returns jsonb language plpgsql stable security definer set search_path = public, extensions as $$
begin
  if _role() not in ('super_admin', 'admin') then raise exception 'NOT_ALLOWED: school settings are for administrators'; end if;
  return jsonb_build_object('can_edit', _role() = 'super_admin',
    'values', coalesce((select jsonb_object_agg(s.key, s.value) from _settings s where _settings_whitelist() ? s.key), '{}'::jsonb));
end $$;

create or replace function _settings_save(p_values jsonb) returns jsonb language plpgsql volatile security definer set search_path = public, extensions as $$
declare k text; v text; w jsonb := _settings_whitelist(); r jsonb; n int := 0; old text; ch jsonb := '{}'::jsonb;
begin
  if _role() <> 'super_admin' then raise exception 'NOT_ALLOWED: only the super administrator changes school settings'; end if;
  if p_values is null or jsonb_typeof(p_values) <> 'object' then raise exception 'BAD_INPUT: nothing to save'; end if;
  for k in select jsonb_object_keys(p_values) loop
    r := w -> k;
    if r is null then raise exception 'BAD_INPUT: % cannot be changed here', k; end if;
    v := btrim(coalesce(p_values ->> k, ''));
    if v = '' and coalesce((r->>'req')::boolean, false) then raise exception 'BAD_INPUT: % cannot be empty', replace(k, '_', ' '); end if;
    if v <> '' then
      case r->>'t'
        when 'text' then if length(v) > (r->>'max')::int then raise exception 'BAD_INPUT: % is too long (most % characters)', replace(k, '_', ' '), r->>'max'; end if;
        when 'phone' then if v !~ '^\+?[0-9][0-9 ]{6,18}$' then raise exception 'BAD_INPUT: write the phone number like +250788534320'; end if;
        when 'email' then if v !~ '^[^@ ]+@[^@ ]+\.[^@ ]+$' then raise exception 'BAD_INPUT: that email address looks wrong'; end if;
        when 'url' then if v !~ '^https://[^ ]+$' then raise exception 'BAD_INPUT: the address must start with https://'; end if;
        when 'int' then if v !~ '^[0-9]{1,6}$' or v::int < (r->>'min')::int or v::int > (r->>'max')::int then raise exception 'BAD_INPUT: % must be a whole number from % to %', replace(k, '_', ' '), r->>'min', r->>'max'; end if;
        when 'num' then if v !~ '^[0-9]{1,9}(\.[0-9]{1,2})?$' or v::numeric < (r->>'min')::numeric or v::numeric > (r->>'max')::numeric then raise exception 'BAD_INPUT: % must be a number from % to %', replace(k, '_', ' '), r->>'min', r->>'max'; end if;
        when 'bool' then if v not in ('true', 'false') then raise exception 'BAD_INPUT: % must be on or off', replace(k, '_', ' '); end if;
        when 'enum' then if not (r->'values') ? v then raise exception 'BAD_INPUT: % must be one of %', replace(k, '_', ' '), (select string_agg(x, ', ') from jsonb_array_elements_text(r->'values') x); end if;
      end case;
    end if;
    select value into old from _settings where key = k;
    if old is distinct from v then
      insert into _settings (key, value, is_public, updated_at, updated_by) values (k, v, false, now(), _caller_id())
        on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = excluded.updated_by;
      ch := ch || jsonb_build_object(k, jsonb_build_object('from', old, 'to', v)); n := n + 1;
    end if;
  end loop;
  if n > 0 then
    insert into _audit_log (user_id, role, action, entity, entity_id, detail) values (_caller_id(), _role(), 'update', 'school_settings', 'settings', jsonb_build_object('changed', ch));
  end if;
  return jsonb_build_object('ok', true, 'changed', n);
end $$;

grant execute on function _settings_load() to anon, authenticated;
grant execute on function _settings_save(jsonb) to anon, authenticated;

commit;
notify pgrst, 'reload schema';
select 'ok: 042_school_settings' as result;
