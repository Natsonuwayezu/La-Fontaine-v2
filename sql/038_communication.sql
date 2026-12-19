-- 038  Communication: announcements to staff, a notification inbox (the bell) and personal reminders.
-- Administrators and the super administrator send announcements; everyone reads their own inbox and keeps their own reminders.
-- Run after 010. Safe to run twice.
begin;

create table if not exists _announcements (
  id bigint generated always as identity primary key,
  title text not null, body text not null,
  audience text not null check (audience in ('all', 'teachers', 'accountants', 'admins', 'user')),
  target_user_id bigint references _users(id) on delete cascade,
  created_by bigint references _users(id), created_at timestamptz not null default now(),
  check ((audience = 'user') = (target_user_id is not null)));
create table if not exists _notifications (
  id bigint generated always as identity primary key,
  user_id bigint not null references _users(id) on delete cascade,
  kind text not null default 'info', title text not null, body text, link text,
  announcement_id bigint references _announcements(id) on delete cascade,
  created_at timestamptz not null default now(), read_at timestamptz);
create index if not exists _notifications_user on _notifications (user_id, read_at, created_at desc);
create table if not exists _reminders (
  id bigint generated always as identity primary key,
  user_id bigint not null references _users(id) on delete cascade,
  title text not null, note text, due_date date, priority text not null default 'normal' check (priority in ('low', 'normal', 'high')),
  done boolean not null default false, done_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create index if not exists _reminders_user on _reminders (user_id, done, due_date);

do $$ declare t text; begin
  foreach t in array array['_announcements', '_notifications', '_reminders'] loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from anon, authenticated', t);
    execute format('revoke all on sequence %I from anon, authenticated', t || '_id_seq');
  end loop;
end $$;
drop trigger if exists _announcements_audit on _announcements; create trigger _announcements_audit after insert or delete on _announcements for each row execute function _audit_trigger();
drop trigger if exists _reminders_touch on _reminders; create trigger _reminders_touch before update on _reminders for each row execute function _touch_updated_at();

-- other parts of the system can drop a note in someone's inbox with this
create or replace function _notify(p_user bigint, p_title text, p_body text default null, p_link text default null, p_kind text default 'info') returns void
language sql security definer set search_path = public, extensions as $$
  insert into _notifications (user_id, kind, title, body, link) select p_user, coalesce(p_kind, 'info'), p_title, p_body, p_link where p_user is not null and exists (select 1 from _users where id = p_user and is_active)
$$;
revoke all on function _notify(bigint, text, text, text, text) from public, anon, authenticated;

create or replace function _comm_check() returns void language plpgsql stable security definer set search_path = public, extensions as $$
begin if _role() not in ('super_admin', 'admin', 'teacher', 'accountant') then raise exception 'NOT_ALLOWED: sign in first'; end if; end $$;
revoke all on function _comm_check() from public, anon, authenticated;

create or replace function _ann_send(p_title text, p_body text, p_audience text, p_user bigint default null) returns int
language plpgsql security definer set search_path = public, extensions as $$
declare a bigint; n int; me bigint := _caller_id(); t text := btrim(coalesce(p_title, '')); b text := btrim(coalesce(p_body, ''));
begin
  if _role() not in ('super_admin', 'admin') then raise exception 'NOT_ALLOWED: only administrators send announcements'; end if;
  if t = '' or b = '' then raise exception 'BAD_INPUT: write a title and a message'; end if;
  if length(t) > 120 then raise exception 'BAD_INPUT: the title is too long (120 characters at most)'; end if;
  if length(b) > 4000 then raise exception 'BAD_INPUT: the message is too long (4000 characters at most)'; end if;
  if p_audience not in ('all', 'teachers', 'accountants', 'admins', 'user') then raise exception 'BAD_INPUT: choose who should receive it'; end if;
  if p_audience = 'user' and not exists (select 1 from _users where id = p_user and is_active) then raise exception 'BAD_INPUT: choose a person'; end if;
  insert into _announcements (title, body, audience, target_user_id, created_by) values (t, b, p_audience, case when p_audience = 'user' then p_user end, me) returning id into a;
  insert into _notifications (user_id, kind, title, body, link, announcement_id)
    select u.id, 'announcement', t, left(b, 240), '#/announcements', a from _users u
    where u.is_active and u.id is distinct from me and case p_audience when 'all' then true when 'teachers' then u.role = 'teacher' when 'accountants' then u.role = 'accountant'
      when 'admins' then u.role in ('admin', 'super_admin') else u.id = p_user end;
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function _ann_list(p_limit int default 50) returns jsonb language plpgsql stable security definer set search_path = public, extensions as $$
declare r text := _role(); me bigint := _caller_id();
begin
  perform _comm_check();
  return coalesce((select jsonb_agg(x order by (x->>'at') desc) from (
    select jsonb_build_object('id', a.id, 'title', a.title, 'body', a.body, 'audience', a.audience, 'at', a.created_at,
      'from', (select name from _users where id = a.created_by), 'to', (select name from _users where id = a.target_user_id),
      'sent', case when r in ('super_admin', 'admin') then (select count(*) from _notifications n where n.announcement_id = a.id) end,
      'read', case when r in ('super_admin', 'admin') then (select count(*) from _notifications n where n.announcement_id = a.id and n.read_at is not null) end,
      'mine', a.created_by = me) x
    from _announcements a
    where r in ('super_admin', 'admin') or exists (select 1 from _notifications n where n.announcement_id = a.id and n.user_id = me)
    order by a.created_at desc limit greatest(least(coalesce(p_limit, 50), 200), 1)) z), '[]'::jsonb);
end $$;

create or replace function _ann_delete(p_id bigint) returns boolean language plpgsql security definer set search_path = public, extensions as $$
begin
  if _role() not in ('super_admin', 'admin') then raise exception 'NOT_ALLOWED: only administrators delete announcements'; end if;
  if _role() = 'admin' and not exists (select 1 from _announcements where id = p_id and created_by = _caller_id()) then raise exception 'NOT_ALLOWED: you can delete only your own announcements'; end if;
  delete from _announcements where id = p_id;
  if not found then raise exception 'NOT_FOUND: announcement not found'; end if; return true;
end $$;

create or replace function _ann_recipients() returns jsonb language plpgsql stable security definer set search_path = public, extensions as $$
begin
  if _role() not in ('super_admin', 'admin') then raise exception 'NOT_ALLOWED: only administrators send announcements'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'role', role) order by name) from _users where is_active and id <> _caller_id()), '[]'::jsonb);
end $$;

create or replace function _notif_count() returns jsonb language plpgsql stable security definer set search_path = public, extensions as $$
declare me bigint := _caller_id();
begin
  perform _comm_check();
  return jsonb_build_object('unread', (select count(*) from _notifications where user_id = me and read_at is null),
    'reminders', (select count(*) from _reminders where user_id = me and not done and due_date is not null and due_date <= current_date));
end $$;

create or replace function _notif_list(p_limit int default 60, p_unread boolean default false) returns jsonb language plpgsql stable security definer set search_path = public, extensions as $$
declare me bigint := _caller_id();
begin
  perform _comm_check();
  return coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'kind', n.kind, 'title', n.title, 'body', n.body, 'link', n.link, 'at', n.created_at, 'read', n.read_at is not null) order by n.created_at desc)
    from (select * from _notifications where user_id = me and (not coalesce(p_unread, false) or read_at is null) order by created_at desc limit greatest(least(coalesce(p_limit, 60), 200), 1)) n), '[]'::jsonb);
end $$;

create or replace function _notif_read(p_id bigint default null) returns int language plpgsql security definer set search_path = public, extensions as $$
declare n int;
begin
  perform _comm_check();
  update _notifications set read_at = now() where user_id = _caller_id() and read_at is null and (p_id is null or id = p_id);
  get diagnostics n = row_count; return n;
end $$;

create or replace function _notif_clear() returns int language plpgsql security definer set search_path = public, extensions as $$
declare n int;
begin
  perform _comm_check();
  delete from _notifications where user_id = _caller_id() and read_at is not null;
  get diagnostics n = row_count; return n;
end $$;

-- personal reminders
create or replace function _rem_list(p_show_done boolean default false) returns jsonb language plpgsql stable security definer set search_path = public, extensions as $$
begin
  perform _comm_check();
  return coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'title', r.title, 'note', r.note, 'due', r.due_date, 'priority', r.priority, 'done', r.done, 'overdue', not r.done and r.due_date < current_date)
    order by r.done, r.due_date nulls last, case r.priority when 'high' then 0 when 'normal' then 1 else 2 end, r.id)
    from _reminders r where r.user_id = _caller_id() and (coalesce(p_show_done, false) or not r.done)), '[]'::jsonb);
end $$;

create or replace function _rem_save(p_id bigint, p_title text, p_note text, p_due date, p_priority text default 'normal') returns bigint
language plpgsql security definer set search_path = public, extensions as $$
declare v bigint; t text := btrim(coalesce(p_title, ''));
begin
  perform _comm_check();
  if t = '' then raise exception 'BAD_INPUT: write what to remember'; end if;
  if length(t) > 200 then raise exception 'BAD_INPUT: the title is too long'; end if;
  if coalesce(p_priority, 'normal') not in ('low', 'normal', 'high') then raise exception 'BAD_INPUT: priority must be low, normal or high'; end if;
  if p_id is null then insert into _reminders (user_id, title, note, due_date, priority) values (_caller_id(), t, nullif(btrim(coalesce(p_note, '')), ''), p_due, coalesce(p_priority, 'normal')) returning id into v;
  else update _reminders set title = t, note = nullif(btrim(coalesce(p_note, '')), ''), due_date = p_due, priority = coalesce(p_priority, 'normal') where id = p_id and user_id = _caller_id() returning id into v;
    if v is null then raise exception 'NOT_FOUND: reminder not found'; end if; end if;
  return v;
end $$;

create or replace function _rem_done(p_id bigint, p_done boolean) returns boolean language plpgsql security definer set search_path = public, extensions as $$
begin
  perform _comm_check();
  update _reminders set done = coalesce(p_done, true), done_at = case when coalesce(p_done, true) then now() end where id = p_id and user_id = _caller_id();
  if not found then raise exception 'NOT_FOUND: reminder not found'; end if; return true;
end $$;

create or replace function _rem_delete(p_id bigint) returns boolean language plpgsql security definer set search_path = public, extensions as $$
begin
  perform _comm_check();
  delete from _reminders where id = p_id and user_id = _caller_id();
  if not found then raise exception 'NOT_FOUND: reminder not found'; end if; return true;
end $$;

grant execute on function _ann_send(text, text, text, bigint), _ann_list(int), _ann_delete(bigint), _ann_recipients(), _notif_count(), _notif_list(int, boolean), _notif_read(bigint), _notif_clear(),
  _rem_list(boolean), _rem_save(bigint, text, text, date, text), _rem_done(bigint, boolean), _rem_delete(bigint) to anon, authenticated;

commit;
notify pgrst, 'reload schema';
select 'ok: 038_communication' as result;
