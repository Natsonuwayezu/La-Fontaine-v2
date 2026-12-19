-- 036  Timetable: one lesson per class, day and period. Super administrator edits; the administrator and teachers look.
-- A teacher or room cannot be in two places at overlapping times (old data that already clashes is kept and flagged).
-- Copies the old timetable_slots table when it exists. Run after 008 and 014. Safe to run twice.
begin;

create table if not exists _timetable (
  id         bigint generated always as identity primary key,
  year_id    bigint not null references _years(id),
  class_id   bigint not null references _classes(id),
  day        smallint not null check (day between 1 and 6),
  slot       text not null check (slot ~ '^[0-2][0-9]:[0-5][0-9]-[0-2][0-9]:[0-5][0-9]$'),
  subject_id bigint references _subjects(id),
  teacher_id bigint references _users(id),
  room       text,
  notes      text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (year_id, class_id, day, slot)
);
create index if not exists _timetable_teacher on _timetable (year_id, teacher_id, day);
alter table _timetable enable row level security;
revoke all on _timetable from anon, authenticated;
revoke all on sequence _timetable_id_seq from anon, authenticated;
drop trigger if exists _timetable_touch on _timetable; create trigger _timetable_touch before update on _timetable for each row execute function _touch_updated_at();
drop trigger if exists _timetable_audit on _timetable; create trigger _timetable_audit after insert or update or delete on _timetable for each row execute function _audit_trigger();

-- 'HH:MM-HH:MM' -> start and end in minutes
create or replace function _tt_mins(p_slot text) returns int[] language sql immutable as $$
  select array[split_part(split_part(p_slot, '-', 1), ':', 1)::int * 60 + split_part(split_part(p_slot, '-', 1), ':', 2)::int,
               split_part(split_part(p_slot, '-', 2), ':', 1)::int * 60 + split_part(split_part(p_slot, '-', 2), ':', 2)::int]
$$;

create or replace function _tt_clash(p_year bigint, p_class bigint, p_day int, p_slot text, p_teacher bigint, p_room text, p_exclude bigint default null) returns text
language plpgsql stable security definer set search_path = public, extensions as $$
declare m int[] := _tt_mins(p_slot); r record;
begin
  if p_teacher is not null then
    select t.class_id, t.slot into r from _timetable t where t.year_id = p_year and t.day = p_day and t.teacher_id = p_teacher and t.id is distinct from p_exclude and t.class_id <> p_class
       and (_tt_mins(t.slot))[1] < m[2] and (_tt_mins(t.slot))[2] > m[1] limit 1;
    if found then return (select name from _users where id = p_teacher) || ' already teaches ' || _p_class_name(r.class_id, p_year) || ' at ' || r.slot; end if;
  end if;
  if nullif(btrim(coalesce(p_room, '')), '') is not null then
    select t.class_id, t.slot into r from _timetable t where t.year_id = p_year and t.day = p_day and lower(t.room) = lower(btrim(p_room)) and t.id is distinct from p_exclude and t.class_id <> p_class
       and (_tt_mins(t.slot))[1] < m[2] and (_tt_mins(t.slot))[2] > m[1] limit 1;
    if found then return 'Room ' || btrim(p_room) || ' is used by ' || _p_class_name(r.class_id, p_year) || ' at ' || r.slot; end if;
  end if;
  return null;
end $$;
revoke all on function _tt_mins(text), _tt_clash(bigint, bigint, int, text, bigint, text, bigint) from public, anon, authenticated;

create or replace function _tt_access(p_year bigint, p_class bigint) returns void
language plpgsql stable security definer set search_path = public, extensions as $$
begin
  if _role() in ('super_admin', 'admin') then return; end if;
  if _role() = 'teacher' and (exists (select 1 from _teaching where year_id = p_year and class_id = p_class and teacher_id = _caller_id())
       or exists (select 1 from _class_years where year_id = p_year and class_id = p_class and teacher_id = _caller_id()) or exists (select 1 from _timetable where year_id = p_year and class_id = p_class and teacher_id = _caller_id())) then return; end if;
  raise exception 'NOT_ALLOWED: this class is not assigned to you';
end $$;
revoke all on function _tt_access(bigint, bigint) from public, anon, authenticated;

create or replace function _tt_options(p_year bigint default null) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare y bigint := _p_year(p_year);
begin
  if _role() not in ('super_admin', 'admin', 'teacher') then raise exception 'NOT_ALLOWED: the timetable is for teachers and administrators'; end if;
  return jsonb_build_object('year', jsonb_build_object('id', y, 'name', (select name from _years where id = y)), 'role', _role(), 'can_edit', _role() = 'super_admin',
    'years', (select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'active', t.is_active) order by t.start_date desc) from _years t),
    'classes', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', _p_class_name(c.id, y)) order by c.sort_order, c.id) from _class_years cy join _classes c on c.id = cy.class_id
        where cy.year_id = y and (_role() <> 'teacher' or exists (select 1 from _teaching t where t.year_id = y and t.class_id = c.id and t.teacher_id = _caller_id())
              or cy.teacher_id = _caller_id() or exists (select 1 from _timetable tt where tt.year_id = y and tt.class_id = c.id and tt.teacher_id = _caller_id()))), '[]'::jsonb),
    'subjects', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name) order by s.name) from _subjects s where s.is_active), '[]'::jsonb),
    'teachers', case when _role() in ('super_admin', 'admin') then coalesce((select jsonb_agg(jsonb_build_object('id', u.id, 'name', u.name) order by u.name) from _users u where u.role = 'teacher' and u.is_active), '[]'::jsonb) else '[]'::jsonb end);
end $$;

create or replace function _tt_class(p_year bigint, p_class bigint) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare y bigint := _p_year(p_year);
begin
  perform _tt_access(y, p_class);
  return jsonb_build_object('class', jsonb_build_object('id', p_class, 'name', _p_class_name(p_class, y)),
    'slots', coalesce((select jsonb_agg(jsonb_build_object('slot', z.slot, 'cells', coalesce((
         select jsonb_object_agg(t.day::text, jsonb_build_object('id', t.id, 'subject_id', t.subject_id, 'subject', (select name from _subjects where id = t.subject_id), 'teacher_id', t.teacher_id,
                'teacher', (select name from _users where id = t.teacher_id), 'room', t.room, 'mine', t.teacher_id = _caller_id(),
                'clash', _tt_clash(y, p_class, t.day, t.slot, t.teacher_id, t.room, t.id)))
         from _timetable t where t.year_id = y and t.class_id = p_class and t.slot = z.slot), '{}'::jsonb)) order by (_tt_mins(z.slot))[1])
       from (select distinct slot from _timetable where year_id = y and class_id = p_class) z), '[]'::jsonb));
end $$;

-- one teacher's week (a teacher sees her own; administrators choose a teacher)
create or replace function _tt_teacher(p_year bigint, p_teacher bigint default null) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare y bigint := _p_year(p_year); tid bigint;
begin
  if _role() = 'teacher' then tid := _caller_id(); elsif _role() in ('super_admin', 'admin') then tid := p_teacher; else raise exception 'NOT_ALLOWED: the timetable is for teachers and administrators'; end if;
  if tid is null then return jsonb_build_object('teacher', null, 'slots', '[]'::jsonb); end if;
  return jsonb_build_object('teacher', (select name from _users where id = tid),
    'slots', coalesce((select jsonb_agg(jsonb_build_object('slot', z.slot, 'cells', coalesce((
         select jsonb_object_agg(t.day::text, jsonb_build_object('class', _p_class_name(t.class_id, y), 'subject', (select name from _subjects where id = t.subject_id), 'room', t.room))
         from _timetable t where t.year_id = y and t.teacher_id = tid and t.slot = z.slot), '{}'::jsonb)) order by (_tt_mins(z.slot))[1])
       from (select distinct slot from _timetable where year_id = y and teacher_id = tid) z), '[]'::jsonb));
end $$;

create or replace function _tt_save(p_year bigint, p_class bigint, p_day int, p_slot text, p_subject bigint, p_teacher bigint, p_room text default null) returns jsonb
language plpgsql volatile security definer set search_path = public, extensions as $$
declare y bigint := _p_year(p_year); v_slot text := btrim(coalesce(p_slot, '')); m int[]; why text; nid bigint;
begin
  if _role() <> 'super_admin' then raise exception 'NOT_ALLOWED: only the super administrator changes the timetable'; end if;
  if exists (select 1 from _years where id = y and is_locked) then raise exception 'LOCKED: this year is closed'; end if;
  if not exists (select 1 from _class_years where class_id = p_class and year_id = y) then raise exception 'NOT_FOUND: this class does not run in this year'; end if;
  if v_slot !~ '^[0-2][0-9]:[0-5][0-9]-[0-2][0-9]:[0-5][0-9]$' then raise exception 'BAD_INPUT: write the period as 08:20-09:00'; end if;
  m := _tt_mins(v_slot); if m[1] >= m[2] or m[2] > 24 * 60 then raise exception 'BAD_INPUT: the period must end after it starts'; end if;
  if p_day not between 1 and 6 then raise exception 'BAD_INPUT: choose a day'; end if;
  if p_subject is null then raise exception 'BAD_INPUT: choose a subject'; end if;
  if p_teacher is not null and not exists (select 1 from _users where id = p_teacher and role = 'teacher' and is_active) then raise exception 'BAD_INPUT: choose an active teacher'; end if;
  select id into nid from _timetable where year_id = y and class_id = p_class and day = p_day and slot = v_slot;
  why := _tt_clash(y, p_class, p_day, v_slot, p_teacher, p_room, nid);
  if why is not null then raise exception 'CLASH: %', why; end if;
  insert into _timetable (year_id, class_id, day, slot, subject_id, teacher_id, room) values (y, p_class, p_day, v_slot, p_subject, p_teacher, nullif(btrim(coalesce(p_room, '')), ''))
  on conflict (year_id, class_id, day, slot) do update set subject_id = excluded.subject_id, teacher_id = excluded.teacher_id, room = excluded.room returning id into nid;
  return jsonb_build_object('ok', true, 'id', nid);
end $$;

create or replace function _tt_delete(p_id bigint) returns jsonb
language plpgsql volatile security definer set search_path = public, extensions as $$
begin
  if _role() <> 'super_admin' then raise exception 'NOT_ALLOWED: only the super administrator changes the timetable'; end if;
  delete from _timetable t where t.id = p_id and not exists (select 1 from _years where id = t.year_id and is_locked);
  return jsonb_build_object('ok', true);
end $$;

create or replace function _tt_copy(p_from bigint, p_to bigint) returns jsonb
language plpgsql volatile security definer set search_path = public, extensions as $$
declare n int;
begin
  if _role() <> 'super_admin' then raise exception 'NOT_ALLOWED: only the super administrator changes the timetable'; end if;
  if p_from = p_to then raise exception 'BAD_INPUT: choose a different year to copy from'; end if;
  if exists (select 1 from _years where id = p_to and is_locked) then raise exception 'LOCKED: that year is closed'; end if;
  insert into _timetable (year_id, class_id, day, slot, subject_id, teacher_id, room)
  select p_to, t.class_id, t.day, t.slot, t.subject_id, t.teacher_id, t.room from _timetable t
   where t.year_id = p_from and exists (select 1 from _class_years cy where cy.class_id = t.class_id and cy.year_id = p_to)
  on conflict do nothing;
  get diagnostics n = row_count;
  return jsonb_build_object('ok', true, 'copied', n);
end $$;

grant execute on function _tt_options(bigint), _tt_class(bigint, bigint), _tt_teacher(bigint, bigint), _tt_save(bigint, bigint, int, text, bigint, bigint, text), _tt_delete(bigint), _tt_copy(bigint, bigint) to anon, authenticated;

-- ───────── copy the old timetable (reads it, never changes it) ─────────
do $$
begin
  if to_regclass('public.timetable_slots') is not null then
    insert into _timetable (year_id, class_id, day, slot, subject_id, teacher_id, room)
    select o.academic_year_id, o.class_id,
           case lower(btrim(o.day)) when 'monday' then 1 when 'tuesday' then 2 when 'wednesday' then 3 when 'thursday' then 4 when 'friday' then 5 when 'saturday' then 6 end,
           btrim(o.time_slot), o.subject_id, o.teacher_id, nullif(btrim(coalesce(o.room, '')), '')
      from timetable_slots o
     where exists (select 1 from _years y where y.id = o.academic_year_id) and exists (select 1 from _classes c where c.id = o.class_id)
       and exists (select 1 from _subjects s where s.id = o.subject_id) and btrim(o.time_slot) ~ '^[0-2][0-9]:[0-5][0-9]-[0-2][0-9]:[0-5][0-9]$'
       and lower(btrim(o.day)) in ('monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday')
    on conflict (year_id, class_id, day, slot) do nothing;
  end if;
end $$;
update _timetable t set teacher_id = null where teacher_id is not null and not exists (select 1 from _users u where u.id = t.teacher_id);

commit;
notify pgrst, 'reload schema';
select 'ok: 036_timetable' as result,
       (select count(*) from _timetable) as copied,
       (select count(*) from timetable_slots) as old_rows;
