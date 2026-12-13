-- 008_classes_subjects.sql
-- Stage 1: checked functions for classes (with their per-year details) and report profiles.
-- Run after 007. Safe to run more than once. TEST database only.
-- Subjects and single profile rows are edited directly (super administrator only, audited by 007).

create or replace function _save_class(p_id bigint, p_code text, p_name text, p_level text, p_sort integer, p_capacity integer,
                                       p_year bigint, p_display text, p_group text, p_teacher bigint)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_id bigint := p_id; v_code text := upper(trim(coalesce(p_code, ''))); v_name text := trim(coalesce(p_name, '')); v_disp text := trim(coalesce(p_display, ''));
begin
  if not _is_super() then return _err('Only the super administrator can do this.'); end if;
  if v_code = '' or v_name = '' then return _err('Give the class a code and a name.'); end if;
  if p_level not in ('Nursery','Primary') then return _err('Choose Nursery or Primary.'); end if;
  if p_capacity is not null and p_capacity < 0 then return _err('Capacity cannot be negative.'); end if;
  if p_year is not null then
    if not exists (select 1 from _years where id = p_year) then return _err('That year does not exist.'); end if;
    if exists (select 1 from _years where id = p_year and is_locked) then return _err('That year is closed. Reopen it first.'); end if;
    if p_group not in ('nursery','lower','upper') then return _err('Choose the report group (nursery, lower or upper primary).'); end if;
    if p_teacher is not null and not exists (select 1 from _users where id = p_teacher and is_active) then return _err('That teacher is not an active account.'); end if;
  end if;
  if v_id is null then
    insert into _classes (code, name, level, sort_order, capacity) values (v_code, v_name, p_level, p_sort, p_capacity) returning id into v_id;
  else
    update _classes set code = v_code, name = v_name, level = p_level, sort_order = p_sort, capacity = p_capacity where id = v_id;
    if not found then return _err('That class does not exist.'); end if;
  end if;
  if p_year is not null then
    insert into _class_years (class_id, year_id, display_name, report_group, teacher_id)
      values (v_id, p_year, case when v_disp = '' then v_name else v_disp end, p_group, p_teacher)
    on conflict (class_id, year_id) do update set display_name = excluded.display_name, report_group = excluded.report_group, teacher_id = excluded.teacher_id;
  end if;
  return jsonb_build_object('ok', true, 'class_id', v_id);
exception when unique_violation then return _err('Another class already uses that code or name.');
end $$;

-- swap a report-profile row with its neighbour (p_dir: -1 = up, 1 = down)
create or replace function _move_profile(p_id bigint, p_dir integer)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare r _subject_profiles%rowtype; nb _subject_profiles%rowtype;
begin
  if not _is_super() then return _err('Only the super administrator can do this.'); end if;
  select * into r from _subject_profiles where id = p_id; if not found then return _err('That row does not exist.'); end if;
  if p_dir < 0 then
    select * into nb from _subject_profiles where year_id = r.year_id and report_group = r.report_group and sort_order < r.sort_order order by sort_order desc limit 1;
  else
    select * into nb from _subject_profiles where year_id = r.year_id and report_group = r.report_group and sort_order > r.sort_order order by sort_order asc limit 1;
  end if;
  if not found then return jsonb_build_object('ok', true, 'moved', false); end if;
  update _subject_profiles set sort_order = -r.id where id = r.id;
  update _subject_profiles set sort_order = r.sort_order where id = nb.id;
  update _subject_profiles set sort_order = nb.sort_order where id = r.id;
  return jsonb_build_object('ok', true, 'moved', true);
exception when others then return _err(sqlerrm);
end $$;

create or replace function _copy_profiles(p_from bigint, p_to bigint, p_replace boolean default false)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare n int;
begin
  if not _is_super() then return _err('Only the super administrator can do this.'); end if;
  if p_from = p_to then return _err('Choose a different year to copy from.'); end if;
  if exists (select 1 from _years where id = p_to and is_locked) then return _err('That year is closed.'); end if;
  if exists (select 1 from _subject_profiles where year_id = p_to) then
    if not coalesce(p_replace, false) then return _err('That year already has report profiles.'); end if;
    delete from _subject_profiles where year_id = p_to;
  end if;
  insert into _subject_profiles (year_id, report_group, sort_order, display_name, source_subject_ids, test_max, exam_max, midterm_max, is_core)
    select p_to, report_group, sort_order, display_name, source_subject_ids, test_max, exam_max, midterm_max, is_core from _subject_profiles where year_id = p_from;
  get diagnostics n = row_count;
  return jsonb_build_object('ok', true, 'copied', n);
exception when others then return _err(sqlerrm);
end $$;

revoke all on function _save_class(bigint,text,text,text,integer,integer,bigint,text,text,bigint), _move_profile(bigint,integer), _copy_profiles(bigint,bigint,boolean) from public;
grant execute on function _save_class(bigint,text,text,text,integer,integer,bigint,text,text,bigint), _move_profile(bigint,integer), _copy_profiles(bigint,bigint,boolean) to anon, authenticated;

notify pgrst, 'reload schema';
select 'ok: 008_classes_subjects' as result;
