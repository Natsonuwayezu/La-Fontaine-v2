-- 020_copy_data_stage0.sql
-- Stage 0: copies reference data and accounts from the OLD tables into the new "_" tables.
-- Old tables are only read, never changed. Ids are kept, so later copies can reuse them.
-- Safe to run more than once (rows that already exist are skipped).
-- Run after 001, 005 and 006. TEST database only.

-- years
insert into _years (id, name, start_date, end_date, is_active, is_locked, locked_at, locked_by)
overriding system value
select id, name, start_date, end_date, coalesce(is_active,false), coalesce(is_locked,false), locked_at, locked_by
from academic_years on conflict (id) do nothing;
select setval(pg_get_serial_sequence('_years','id'), coalesce((select max(id) from _years),1));

-- terms: term_number is the position of the term inside its year
insert into _terms (id, year_id, term_number, name, start_date, end_date, midterm_date, status, is_locked)
overriding system value
select t.id, t.academic_year_id,
       row_number() over (partition by t.academic_year_id order by t.start_date, t.id),
       t.name, t.start_date, t.end_date, t.midterm_date,
       case when t.is_active then 'active' when t.end_date < current_date then 'completed' else 'upcoming' end,
       coalesce(t.is_locked,false)
from terms t where t.academic_year_id is not null on conflict (id) do nothing;
select setval(pg_get_serial_sequence('_terms','id'), coalesce((select max(id) from _terms),1));

-- classes
insert into _classes (id, code, name, level, sort_order, capacity, is_active)
overriding system value
select id, code, name, level, sort_order, capacity, coalesce(is_active,true) from classes on conflict (id) do nothing;
select setval(pg_get_serial_sequence('_classes','id'), coalesce((select max(id) from _classes),1));

-- subjects
insert into _subjects (id, code, name, level, sort_order, is_active)
overriding system value
select id, code, name, level, sort_order, coalesce(is_active,true) from subjects on conflict (id) do nothing;
select setval(pg_get_serial_sequence('_subjects','id'), coalesce((select max(id) from _subjects),1));

-- report profiles (maxima per year and group)
insert into _subject_profiles (id, year_id, report_group, sort_order, display_name, source_subject_ids, test_max, exam_max, midterm_max, is_core)
overriding system value
select id, academic_year_id, class_group, sort_order, display_name, source_subject_ids::bigint[], test_max, exam_max, midterm_max, is_core
from report_profiles on conflict (id) do nothing;
select setval(pg_get_serial_sequence('_subject_profiles','id'), coalesce((select max(id) from _subject_profiles),1));

-- grading scale
insert into _grading_scale (id, year_id, grade, min_pct, max_pct, description, color, sort_order)
overriding system value
select id, academic_year_id, grade, min_percentage, max_percentage, description, color, sort_order
from grading_scale on conflict (id) do nothing;
select setval(pg_get_serial_sequence('_grading_scale','id'), coalesce((select max(id) from _grading_scale),1));

-- accounts (the shared "System" login, id 0, is not copied)
insert into _users (id, name, username, email, phone, department, role, hire_date, is_active, last_login, created_at)
overriding system value
select id, name, username, nullif(email,''), phone, department, role, hire_date, coalesce(is_active,true), last_login, coalesce(created_at, now())
from teachers where id <> 0 on conflict (id) do nothing;
select setval(pg_get_serial_sequence('_users','id'), coalesce((select max(id) from _users),1));

-- password hashes move across unchanged (same scheme), so every current password keeps working
insert into _passwords (user_id, password_hash)
select p.source_id, p.password_hash from sms_passwords p
where p.source = 'teacher' and p.source_id in (select id from _users) on conflict (user_id) do nothing;

-- the old shared administrator password becomes one account called "Administrator".
-- To switch it off later:  update _users set is_active = false where username = 'admin' and role = 'admin';
insert into _users (name, username, role)
select 'Administrator', 'admin', 'admin'
where exists (select 1 from sms_passwords where source = 'settings' and source_id = 0)
  and not exists (select 1 from _users where lower(username) = 'admin' and role = 'admin');
insert into _passwords (user_id, password_hash)
select u.id, p.password_hash from _users u join sms_passwords p on p.source = 'settings' and p.source_id = 0
where lower(u.username) = 'admin' and u.role = 'admin' on conflict (user_id) do nothing;

-- class names per year (a class keeps its own name unless that year says otherwise)
insert into _class_years (class_id, year_id, display_name, report_group, teacher_id)
select c.id, y.id, coalesce(n.display_name, c.name),
       case when c.level = 'Nursery' then 'nursery'
            when coalesce(nullif(substring(c.name from '\d+'),'')::int, 9) <= 3 then 'lower'
            else 'upper' end,
       case when y.is_active and exists (select 1 from _users u where u.id = c.class_teacher_id) then c.class_teacher_id end
from classes c cross join _years y
left join class_year_names n on n.class_id = c.id and n.academic_year_id = y.id
where y.name in ('2025-2026','2026-2027')
on conflict (class_id, year_id) do nothing;

-- settings: branding is public on the login screen; nothing secret is copied
insert into _settings (key, value, is_public)
select key, value, key in ('school_name','school_motto','school_location')
from school_settings
where key not in ('admin_password','school_logo','current_academic_year','current_term')
on conflict (key) do nothing;
insert into _settings (key, value, is_public) values
  ('school_tagline', 'Trilingual Nursery & Primary School', true),
  ('session_idle_minutes', '30', false)
on conflict (key) do nothing;

-- check: old count vs new count
select * from (
  select 'years' as what, (select count(*) from academic_years) as old_rows, (select count(*) from _years) as new_rows
  union all select 'terms',    (select count(*) from terms where academic_year_id is not null), (select count(*) from _terms)
  union all select 'classes',  (select count(*) from classes),  (select count(*) from _classes)
  union all select 'subjects', (select count(*) from subjects), (select count(*) from _subjects)
  union all select 'profiles', (select count(*) from report_profiles), (select count(*) from _subject_profiles)
  union all select 'grading',  (select count(*) from grading_scale), (select count(*) from _grading_scale)
  union all select 'users (old minus System, plus Administrator)', (select count(*) from teachers where id <> 0)
        + (case when exists (select 1 from sms_passwords where source='settings' and source_id=0) then 1 else 0 end), (select count(*) from _users)
  union all select 'passwords (accounts that can sign in)', (select count(*) from sms_passwords), (select count(*) from _passwords)
  union all select 'class names (classes x 2 years)', (select count(*) from classes) * 2, (select count(*) from _class_years)
) c order by 1;
