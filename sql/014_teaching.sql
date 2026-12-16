-- 014_teaching.sql
-- Stage 5a: who teaches what. TEST database only. Run after 012_people.sql.
--   * _teaching: one row per teacher, class and subject in a year (a subject may have two teachers).
--   * The class teacher stays in _class_years.teacher_id.
--   * The 156 old assignments are copied in at the end (read-only on the old table, safe to run twice).
--   * A teacher's classes (what she may see on Students and later on Marks) now come from here, not from the old table.
-- Everything is done through functions; the browser cannot touch the table directly.

begin;

create table if not exists _teaching (
  id bigserial primary key,
  year_id bigint not null references _years(id),
  class_id bigint not null references _classes(id),
  subject_id bigint not null references _subjects(id),
  teacher_id bigint not null references _users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (year_id, class_id, subject_id, teacher_id)
);
create index if not exists _teaching_teacher on _teaching (teacher_id, year_id);
create index if not exists _teaching_class on _teaching (class_id, year_id);
alter table _teaching enable row level security;
revoke all on _teaching from anon, authenticated;
revoke all on sequence _teaching_id_seq from anon, authenticated;

drop trigger if exists _teaching_touch on _teaching;
create trigger _teaching_touch before update on _teaching for each row execute function _touch_updated_at();
drop trigger if exists _teaching_audit on _teaching;
create trigger _teaching_audit after insert or update or delete on _teaching for each row execute function _audit_trigger();

-- ───────── her classes: the class she is class teacher of, plus the classes she teaches ─────────
create or replace function _p_my_classes(p_year bigint) returns bigint[]
language plpgsql stable security definer set search_path = public, extensions as $$
declare me bigint := _caller_id();
begin
  if _p_view() <> 'teacher' then return null; end if;
  return coalesce(array(select class_id from _class_years where year_id = p_year and teacher_id = me
                        union select class_id from _teaching where year_id = p_year and teacher_id = me), '{}');
end $$;

-- ───────── helpers ─────────
create or replace function _t_is_teacher(p_user bigint) returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select exists (select 1 from _users u where u.id = p_user and u.is_active
                   and (u.role = 'teacher' or exists (select 1 from _user_roles r where r.user_id = u.id and r.role = 'teacher')))
$$;

create or replace function _t_check_year(p_year bigint) returns void
language plpgsql stable security definer set search_path = public, extensions as $$
declare y _years;
begin
  if not _is_admin() then raise exception 'NOT_ALLOWED: only an administrator can change teaching assignments'; end if;
  select * into y from _years where id = p_year;
  if not found then raise exception 'NOT_FOUND: that year does not exist'; end if;
  if y.is_locked then raise exception 'LOCKED: % is closed, so teaching assignments cannot be changed.', y.name; end if;
end $$;

-- ───────── 1. everything the two pages need, in one call ─────────
create or replace function _teaching_overview(p_year bigint default null) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare y bigint := _p_year(p_year); res jsonb;
begin
  if not _is_admin() then raise exception 'NOT_ALLOWED: only an administrator can open this page'; end if;
  select jsonb_build_object(
    'year', (select jsonb_build_object('id', id, 'name', name, 'locked', is_locked, 'active', is_active) from _years where id = y),
    'years', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'active', is_active) order by id desc) from _years), '[]'::jsonb),
    'classes', coalesce((
      select jsonb_agg(jsonb_build_object(
          'id', c.id, 'name', _p_class_name(c.id, y), 'level', c.level, 'class_teacher_id', cy.teacher_id, 'class_teacher', ct.name,
          'subjects', coalesce((
            select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name,
                'teachers', coalesce((select jsonb_agg(jsonb_build_object('assignment_id', t.id, 'teacher_id', t.teacher_id, 'name', u.name, 'active', u.is_active) order by u.name)
                                        from _teaching t join _users u on u.id = t.teacher_id where t.year_id = y and t.class_id = c.id and t.subject_id = s.id), '[]'::jsonb))
              order by s.sort_order, s.name)
              from _subjects s
             where (s.is_active and s.level = c.level)
                or exists (select 1 from _teaching t where t.year_id = y and t.class_id = c.id and t.subject_id = s.id)), '[]'::jsonb)
        ) order by c.sort_order)
        from _classes c join _class_years cy on cy.class_id = c.id and cy.year_id = y left join _users ct on ct.id = cy.teacher_id
       where c.is_active), '[]'::jsonb),
    'teachers', coalesce((
      select jsonb_agg(jsonb_build_object(
          'id', u.id, 'name', u.name, 'username', u.username, 'phone', u.phone, 'email', u.email, 'is_active', u.is_active, 'role', u.role,
          'roles', coalesce((select jsonb_agg(r.role order by r.role) from _user_roles r where r.user_id = u.id), '[]'::jsonb),
          'class_teacher_of', coalesce((select jsonb_agg(_p_class_name(cy.class_id, y) order by cy.class_id) from _class_years cy where cy.year_id = y and cy.teacher_id = u.id), '[]'::jsonb),
          'teaching', coalesce((select jsonb_agg(jsonb_build_object('assignment_id', t.id, 'class_id', t.class_id, 'class_name', _p_class_name(t.class_id, y), 'subject_id', t.subject_id, 'subject_name', s.name)
                                                 order by c.sort_order, s.sort_order)
                                  from _teaching t join _classes c on c.id = t.class_id join _subjects s on s.id = t.subject_id where t.year_id = y and t.teacher_id = u.id), '[]'::jsonb),
          'last_login', u.last_login
        ) order by u.is_active desc, u.name)
        from _users u
       where _t_is_teacher(u.id) or exists (select 1 from _teaching t where t.teacher_id = u.id and t.year_id = y)
          or exists (select 1 from _class_years cy where cy.teacher_id = u.id and cy.year_id = y)), '[]'::jsonb),
    'gaps', jsonb_build_object(
      'classes_without_class_teacher', (select count(*) from _class_years cy join _classes c on c.id = cy.class_id where cy.year_id = y and c.is_active and cy.teacher_id is null),
      'subjects_without_teacher', (select count(*) from _classes c join _class_years cy on cy.class_id = c.id and cy.year_id = y
                                     join _subjects s on s.is_active and s.level = c.level
                                    where c.is_active and not exists (select 1 from _teaching t where t.year_id = y and t.class_id = c.id and t.subject_id = s.id)),
      'assignments', (select count(*) from _teaching where year_id = y))
  ) into res;
  return res;
end $$;

-- ───────── 2. changes (administrators) ─────────
create or replace function _teaching_assign(p_year bigint, p_class bigint, p_subject bigint, p_teacher bigint) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare nid bigint;
begin
  perform _t_check_year(p_year);
  if not exists (select 1 from _class_years where class_id = p_class and year_id = p_year) then raise exception 'INVALID: that class does not run in this year'; end if;
  if not exists (select 1 from _subjects where id = p_subject and is_active) then raise exception 'INVALID: that subject is not active'; end if;
  if not _t_is_teacher(p_teacher) then raise exception 'INVALID: that person is not an active teacher'; end if;
  insert into _teaching (year_id, class_id, subject_id, teacher_id) values (p_year, p_class, p_subject, p_teacher)
    on conflict (year_id, class_id, subject_id, teacher_id) do nothing returning id into nid;
  if nid is null then raise exception 'DUPLICATE: this teacher already teaches that subject in that class'; end if;
  return jsonb_build_object('id', nid);
end $$;

create or replace function _teaching_unassign(p_id bigint) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare t _teaching;
begin
  select * into t from _teaching where id = p_id;
  if not found then raise exception 'NOT_FOUND: that assignment no longer exists'; end if;
  perform _t_check_year(t.year_id);
  delete from _teaching where id = p_id;
  return jsonb_build_object('id', p_id, 'removed', true);
end $$;

create or replace function _teaching_set_class_teacher(p_year bigint, p_class bigint, p_teacher bigint) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform _t_check_year(p_year);
  if p_teacher is not null and not _t_is_teacher(p_teacher) then raise exception 'INVALID: that person is not an active teacher'; end if;
  update _class_years set teacher_id = p_teacher where class_id = p_class and year_id = p_year;
  if not found then raise exception 'INVALID: that class does not run in this year'; end if;
  return jsonb_build_object('class_id', p_class, 'teacher_id', p_teacher);
end $$;

-- copy last year's assignments into a new year (classes that do not run in the new year are skipped; class teachers are not copied)
create or replace function _teaching_copy(p_from bigint, p_to bigint) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare n int;
begin
  perform _t_check_year(p_to);
  if p_from = p_to then raise exception 'INVALID: choose a different year to copy from'; end if;
  with ins as (
    insert into _teaching (year_id, class_id, subject_id, teacher_id)
    select p_to, t.class_id, t.subject_id, t.teacher_id from _teaching t
     where t.year_id = p_from and exists (select 1 from _class_years cy where cy.class_id = t.class_id and cy.year_id = p_to) and _t_is_teacher(t.teacher_id)
    on conflict do nothing returning 1)
  select count(*) into n from ins;
  return jsonb_build_object('copied', n);
end $$;

grant execute on function _p_my_classes(bigint), _t_is_teacher(bigint), _t_check_year(bigint), _teaching_overview(bigint), _teaching_assign(bigint, bigint, bigint, bigint),
  _teaching_unassign(bigint), _teaching_set_class_teacher(bigint, bigint, bigint), _teaching_copy(bigint, bigint) to anon, authenticated;

-- ───────── 3. copy the old assignments (reads the old table, never changes it) ─────────
do $$
begin
  if to_regclass('public.teacher_assignments') is not null then
    insert into _teaching (year_id, class_id, subject_id, teacher_id)
    select ta.academic_year_id, ta.class_id, ta.subject_id, ta.teacher_id
      from teacher_assignments ta
     where exists (select 1 from _years y where y.id = ta.academic_year_id) and exists (select 1 from _classes c where c.id = ta.class_id)
       and exists (select 1 from _subjects s where s.id = ta.subject_id) and exists (select 1 from _users u where u.id = ta.teacher_id)
    on conflict do nothing;
  end if;
end $$;

commit;

notify pgrst, 'reload schema';

-- check these numbers
select 'old assignments / copied' as check_name, coalesce((select count(*)::text from teacher_assignments), '-') || ' / ' || (select count(*) from _teaching)::text as result
union all select 'assignments by year', coalesce((select string_agg(y.name || ': ' || n, ', ' order by y.id) from (select year_id, count(*) n from _teaching group by 1) t join _years y on y.id = t.year_id), 'none')
union all select 'subjects with two teachers in one class', (select count(*) from (select 1 from _teaching group by year_id, class_id, subject_id having count(*) > 1) z)::text
union all select 'teachers who teach but are not active teachers', (select count(distinct teacher_id) from _teaching t where not _t_is_teacher(t.teacher_id))::text;
