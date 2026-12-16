-- 012_people.sql
-- Stage 4: the people model, rebuilt clean. TEST database only. Run after 006, 007, 008. Safe to run more than once.
--
--   _families          one row per family (address, notes)
--   _guardians         one row per REAL person. Brothers and sisters share the same father and mother row,
--                      so a phone number is corrected once, not once per child.
--   _students          the learner: identity, birth, health, previous school, status
--   _student_guardians who is whose parent or guardian, and who is the main contact
--   _enrollments       which class a learner is in, per year (the single source of "who is in which class")
--
-- Nothing here is readable or writable straight from the browser. Every read and write goes through the
-- functions below, which check who is asking and give each role only the fields it may see:
--   super_admin, admin : everything (admin cannot delete)
--   teacher            : learners of her own classes; name, code, class, gender, age, guardian name and phone
--   accountant         : name, code, class, guardian name and phone only
-- The data from the old tables is copied in later by 013_people_migrate.sql, after you have tested.

-- ───────── 1. tables ─────────
create table if not exists _families (
  id          bigint generated always as identity primary key,
  family_code text unique,
  name        text,
  address     text, province text, district text, sector text, cell text, village text,
  notes       text,
  old_id      bigint unique,                 -- id in the old families table (for the copy)
  legacy      jsonb,                         -- old columns that have no home yet (discounts, ...)
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists _guardians (
  id          bigint generated always as identity primary key,
  family_id   bigint references _families(id) on delete set null,
  first_name  text not null,
  last_name   text,
  national_id text,
  phone       text,
  phone2      text,
  email       text,
  occupation  text,
  employer    text,
  province text, district text, sector text, cell text, village text,
  is_active   boolean not null default true,
  notes       text,
  legacy      jsonb,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists _guardians_family on _guardians (family_id);
create index if not exists _guardians_phone  on _guardians (phone);

create table if not exists _students (
  id                   bigint generated always as identity primary key,
  student_code         text not null unique,
  first_name           text not null,
  last_name            text not null,
  gender               text check (gender in ('F', 'M')),
  date_of_birth        date,
  birthplace           text,
  nationality          text,
  sdms_code            text,
  previous_school      text,
  medical_insurance    text,
  family_id            bigint references _families(id) on delete set null,
  address text, province text, district text, sector text, cell text, village text,
  enrollment_date      date,
  status               text not null default 'Active' check (status in ('Active', 'Transferred', 'Inactive')),
  archived_at          date,
  transfer_destination text,
  transfer_notes       text,
  notes                text,
  old_id               bigint unique,        -- id in the old students table (for the copy)
  legacy               jsonb,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  deleted_at           timestamptz
);
create index if not exists _students_name   on _students (lower(last_name), lower(first_name));
create index if not exists _students_family on _students (family_id);
create index if not exists _students_status on _students (status) where deleted_at is null;

create table if not exists _student_guardians (
  student_id  bigint not null references _students(id)  on delete cascade,
  guardian_id bigint not null references _guardians(id) on delete cascade,
  relation    text   not null default 'Guardian',
  is_primary  boolean not null default false,          -- the main contact for this learner
  primary key (student_id, guardian_id)
);
create index if not exists _student_guardians_g on _student_guardians (guardian_id);

create table if not exists _enrollments (
  id          bigint generated always as identity primary key,
  student_id  bigint not null references _students(id) on delete cascade,
  year_id     bigint not null references _years(id),
  class_id    bigint not null references _classes(id),
  enrolled_on date not null default current_date,
  status      text not null default 'active' check (status in ('active', 'promoted', 'left')),
  notes       text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (student_id, year_id)
);
create index if not exists _enrollments_class on _enrollments (year_id, class_id);

do $$
declare t text;
begin
  foreach t in array array['_families', '_guardians', '_students', '_enrollments'] loop
    execute format('drop trigger if exists %I on %I', t || '_touch', t);
    execute format('create trigger %I before update on %I for each row execute function _touch_updated_at()', t || '_touch', t);
  end loop;
  foreach t in array array['_families', '_guardians', '_students', '_student_guardians', '_enrollments'] loop
    execute format('drop trigger if exists %I on %I', t || '_audit', t);
    execute format('create trigger %I after insert or update or delete on %I for each row execute function _audit_trigger()', t || '_audit', t);
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from anon, authenticated', t);
  end loop;
end $$;

-- ───────── 2. small helpers ─────────
create or replace function _p_year(p_year bigint default null) returns bigint
language sql stable security definer set search_path = public, extensions as $$
  select coalesce(p_year, (select id from _years where is_active order by id desc limit 1), (select max(id) from _years))
$$;

create or replace function _p_class_name(p_class bigint, p_year bigint) returns text
language sql stable security definer set search_path = public, extensions as $$
  select coalesce((select display_name from _class_years where class_id = p_class and year_id = p_year), (select name from _classes where id = p_class), '—')
$$;

-- 'full' (super admin, admin), 'teacher', 'finance' (accountant); anyone else is refused
create or replace function _p_view() returns text
language plpgsql stable security definer set search_path = public, extensions as $$
declare r text := _role();
begin
  if r in ('super_admin', 'admin') then return 'full'; end if;
  if r = 'teacher' then return 'teacher'; end if;
  if r = 'accountant' then return 'finance'; end if;
  raise exception 'NOT_ALLOWED: sign in first';
end $$;

-- the classes a teacher may see in a year: her own class (class teacher) plus the classes she teaches.
-- null means "no limit" (admin, super admin, accountant).
create or replace function _p_my_classes(p_year bigint) returns bigint[]
language plpgsql stable security definer set search_path = public, extensions as $$
declare me bigint := _caller_id(); uname text; tid bigint; res bigint[]; extra bigint[];
begin
  if _p_view() <> 'teacher' then return null; end if;
  select username into uname from _users where id = me;
  res := array(select class_id from _class_years where year_id = p_year and teacher_id = me);
  -- subject assignments still live in the older tables; the match is by username
  if to_regclass('public.teachers') is not null and to_regclass('public.teacher_assignments') is not null then
    begin
      execute 'select id from teachers where lower(username) = lower($1) limit 1' into tid using uname;
      if tid is not null then
        execute 'select coalesce(array_agg(distinct class_id), ''{}'') from teacher_assignments where teacher_id = $1 and academic_year_id = $2' into extra using tid, p_year;
        res := res || coalesce(extra, '{}');
      end if;
    exception when others then null;
    end;
  end if;
  return coalesce(res, '{}');
end $$;

-- the next free learner code, for example STU-2026-0189
create or replace function _p_next_code() returns text
language plpgsql security definer set search_path = public, extensions as $$
declare pre text := 'STU-' || to_char(now() at time zone 'Africa/Kigali', 'YYYY') || '-'; n int;
begin
  select coalesce(max(nullif(regexp_replace(student_code, '^' || pre, ''), student_code)::int), 0) + 1 into n
    from _students where student_code like pre || '%' and substring(student_code from length(pre) + 1) ~ '^[0-9]+$';
  return pre || lpad(n::text, 4, '0');
end $$;

-- ───────── 3. the list ─────────
create or replace function _students_list(
  p_year bigint default null, p_class bigint default null, p_status text default 'Active', p_q text default null,
  p_gender text default null, p_sort text default 'name', p_limit int default 25, p_offset int default 0) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  v text := _p_view(); y bigint := _p_year(p_year); scope bigint[] := _p_my_classes(_p_year(p_year));
  q text := nullif(btrim(coalesce(p_q, '')), ''); pat text; rows jsonb; tot int; cnt jsonb; lim int := least(greatest(coalesce(p_limit, 25), 1), 200);
  strip text[]; dpat text;
begin
  if q is not null then pat := '%' || lower(replace(replace(q, '%', ''), '_', '')) || '%'; end if;
  -- phone numbers are stored the way they were typed ("0788 111 222"), so numbers are compared without spaces or dashes
  if q is not null and length(regexp_replace(q, '\D', '', 'g')) >= 3 then dpat := '%' || regexp_replace(q, '\D', '', 'g') || '%'; end if;
  strip := case v when 'teacher' then array['date_of_birth', 'sdms_code', 'family_id', 'enrolled_on']
                  when 'finance' then array['date_of_birth', 'age', 'gender', 'sdms_code', 'family_id', 'enrolled_on'] else array[]::text[] end;

  create temp table if not exists _p_tmp (id bigint, o1 text, o2 text) on commit drop; truncate _p_tmp;
  insert into _p_tmp
  select s.id, case p_sort when 'code' then s.student_code when 'class' then lpad(coalesce(c.sort_order, 999)::text, 4, '0') when 'newest' then to_char(s.created_at, 'YYYYMMDDHH24MISS') else lower(s.last_name) end,
         lower(s.first_name)
    from _students s
    left join _enrollments e on e.student_id = s.id and e.year_id = y
    left join _classes c on c.id = e.class_id
   where s.deleted_at is null
     and (scope is null or e.class_id = any (scope))
     and (p_class is null or e.class_id = p_class)
     and (p_gender is null or s.gender = p_gender)
     and (pat is null or lower(s.first_name || ' ' || s.last_name) like pat or lower(s.last_name || ' ' || s.first_name) like pat or lower(s.student_code) like pat or lower(coalesce(s.sdms_code, '')) like pat
          or exists (select 1 from _student_guardians sg join _guardians g on g.id = sg.guardian_id
                      where sg.student_id = s.id and (lower(coalesce(g.first_name, '') || ' ' || coalesce(g.last_name, '')) like pat or coalesce(g.phone, '') like pat
                            or (dpat is not null and regexp_replace(coalesce(g.phone, ''), '\D', '', 'g') like dpat))))
   ;

  -- how many learners in each status, under the same filters (so the chips always add up)
  select jsonb_build_object('Active', count(*) filter (where s.status = 'Active'), 'Transferred', count(*) filter (where s.status = 'Transferred'),
                            'Inactive', count(*) filter (where s.status = 'Inactive'), 'All', count(*),
                            'girls', count(*) filter (where s.status = 'Active' and s.gender = 'F'), 'boys', count(*) filter (where s.status = 'Active' and s.gender = 'M'))
    into cnt from _p_tmp t join _students s on s.id = t.id;

  select count(*) into tot from _p_tmp t join _students s on s.id = t.id where p_status is null or p_status = 'All' or s.status = p_status;

  select coalesce(jsonb_agg(o - strip order by ord1 asc, ord2 asc, (o ->> 'id')::bigint), '[]'::jsonb) into rows from (
    select ord1, ord2, jsonb_build_object(
        'id', s.id, 'code', s.student_code, 'first_name', s.first_name, 'last_name', s.last_name, 'name', s.last_name || ' ' || s.first_name,
        'gender', s.gender, 'date_of_birth', s.date_of_birth, 'age', case when s.date_of_birth is null then null else date_part('year', age(current_date, s.date_of_birth))::int end,
        'sdms_code', s.sdms_code, 'status', s.status, 'family_id', s.family_id,
        'class_id', e.class_id, 'class_name', case when e.class_id is null then null else _p_class_name(e.class_id, y) end, 'enrolled_on', e.enrolled_on,
        'guardian_name', gp.nm, 'guardian_phone', gp.ph) o
      from (select t.id, t.o1 ord1, t.o2 ord2 from _p_tmp t join _students s2 on s2.id = t.id where p_status is null or p_status = 'All' or s2.status = p_status
             order by t.o1, t.o2, t.id offset greatest(coalesce(p_offset, 0), 0) limit lim) pg
      join _students s on s.id = pg.id
      left join _enrollments e on e.student_id = s.id and e.year_id = y
      left join lateral (select btrim(coalesce(g.first_name, '') || ' ' || coalesce(g.last_name, '')) nm, g.phone ph
                           from _student_guardians sg join _guardians g on g.id = sg.guardian_id where sg.student_id = s.id
                          order by sg.is_primary desc, case sg.relation when 'Father' then 1 when 'Mother' then 2 else 3 end, g.id limit 1) gp on true) z;

  return jsonb_build_object('year_id', y, 'view', v, 'total', tot, 'counts', cnt, 'rows', rows);
end $$;

-- ───────── 4. what the filter boxes can offer ─────────
create or replace function _students_options(p_year bigint default null) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare v text := _p_view(); y bigint := _p_year(p_year); scope bigint[] := _p_my_classes(_p_year(p_year));
begin
  return jsonb_build_object('view', v,
    'year', (select jsonb_build_object('id', id, 'name', name, 'locked', is_locked, 'active', is_active) from _years where id = y),
    'years', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'active', is_active) order by id desc) from _years), '[]'::jsonb),
    'classes', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', _p_class_name(c.id, y)) order by c.sort_order)
                           from _classes c where exists (select 1 from _class_years cy where cy.class_id = c.id and cy.year_id = y) and (scope is null or c.id = any (scope))), '[]'::jsonb),
    'can_edit', v = 'full');
end $$;

-- ───────── 5. one learner ─────────
create or replace function _student_get(p_id bigint, p_year bigint default null) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare
  v text := _p_view(); y bigint := _p_year(p_year); scope bigint[] := _p_my_classes(_p_year(p_year));
  s _students; e _enrollments; stu jsonb; gs jsonb; sib jsonb; hist jsonb;
begin
  select * into s from _students where id = p_id and deleted_at is null;
  if not found then raise exception 'NOT_FOUND: that learner does not exist'; end if;
  select * into e from _enrollments where student_id = s.id and year_id = y;
  if scope is not null and (e.id is null or not (e.class_id = any (scope))) then raise exception 'NOT_ALLOWED: this learner is not in one of your classes'; end if;

  stu := jsonb_build_object('id', s.id, 'code', s.student_code, 'first_name', s.first_name, 'last_name', s.last_name, 'name', s.last_name || ' ' || s.first_name,
    'status', s.status, 'class_id', e.class_id, 'class_name', case when e.class_id is null then null else _p_class_name(e.class_id, y) end);
  if v <> 'finance' then stu := stu || jsonb_build_object('gender', s.gender, 'age', case when s.date_of_birth is null then null else date_part('year', age(current_date, s.date_of_birth))::int end); end if;
  if v = 'full' then
    stu := stu || jsonb_build_object('date_of_birth', s.date_of_birth, 'birthplace', s.birthplace, 'nationality', s.nationality, 'sdms_code', s.sdms_code, 'previous_school', s.previous_school,
      'medical_insurance', s.medical_insurance, 'family_id', s.family_id, 'address', s.address, 'province', s.province, 'district', s.district, 'sector', s.sector, 'cell', s.cell, 'village', s.village,
      'enrollment_date', s.enrollment_date, 'enrolled_on', e.enrolled_on, 'archived_at', s.archived_at, 'transfer_destination', s.transfer_destination, 'transfer_notes', s.transfer_notes, 'notes', s.notes,
      'created_at', s.created_at, 'updated_at', s.updated_at);
  end if;

  select coalesce(jsonb_agg(
      case when v = 'full' then jsonb_build_object('id', g.id, 'relation', sg.relation, 'is_primary', sg.is_primary, 'first_name', g.first_name, 'last_name', g.last_name, 'national_id', g.national_id,
             'phone', g.phone, 'phone2', g.phone2, 'email', g.email, 'occupation', g.occupation, 'employer', g.employer, 'family_id', g.family_id,
             'shared_with', (select count(*) - 1 from _student_guardians x where x.guardian_id = g.id))
           else jsonb_build_object('id', g.id, 'relation', sg.relation, 'is_primary', sg.is_primary, 'first_name', g.first_name, 'last_name', g.last_name, 'phone', g.phone) end
      order by sg.is_primary desc, case sg.relation when 'Father' then 1 when 'Mother' then 2 else 3 end, g.id), '[]'::jsonb)
    into gs from _student_guardians sg join _guardians g on g.id = sg.guardian_id where sg.student_id = s.id;

  -- brothers and sisters: the same family, or the same father or mother
  if v in ('full', 'finance') then
    select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'code', x.student_code, 'name', x.last_name || ' ' || x.first_name, 'status', x.status,
             'class_name', (select case when ee.class_id is null then null else _p_class_name(ee.class_id, y) end from _enrollments ee where ee.student_id = x.id and ee.year_id = y)) order by x.date_of_birth nulls last, x.id), '[]'::jsonb)
      into sib from _students x where x.deleted_at is null and x.id <> s.id and (
        (s.family_id is not null and x.family_id = s.family_id)
        or exists (select 1 from _student_guardians a join _student_guardians b on b.guardian_id = a.guardian_id where a.student_id = s.id and b.student_id = x.id));
  end if;

  if v = 'full' then
    select coalesce(jsonb_agg(jsonb_build_object('year', yy.name, 'year_id', yy.id, 'class_name', _p_class_name(en.class_id, en.year_id), 'status', en.status, 'enrolled_on', en.enrolled_on) order by yy.id desc), '[]'::jsonb)
      into hist from _enrollments en join _years yy on yy.id = en.year_id where en.student_id = s.id;
  end if;

  return jsonb_build_object('view', v, 'year_id', y, 'student', stu, 'guardians', gs, 'siblings', coalesce(sib, '[]'::jsonb), 'history', coalesce(hist, '[]'::jsonb), 'can_edit', v = 'full');
end $$;

-- ───────── 6. find a brother or sister, to share the family and the parents ─────────
create or replace function _student_find_family(p_q text) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare pat text := '%' || lower(replace(replace(btrim(coalesce(p_q, '')), '%', ''), '_', '')) || '%'; y bigint := _p_year(null);
begin
  if not _is_admin() then raise exception 'NOT_ALLOWED: only an administrator can do this'; end if;
  if length(btrim(coalesce(p_q, ''))) < 2 then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(r) from (
    select jsonb_build_object('id', s.id, 'code', s.student_code, 'name', s.last_name || ' ' || s.first_name, 'family_id', s.family_id,
        'class_name', (select case when e.class_id is null then null else _p_class_name(e.class_id, y) end from _enrollments e where e.student_id = s.id and e.year_id = y),
        'guardians', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'relation', sg.relation, 'first_name', g.first_name, 'last_name', g.last_name, 'national_id', g.national_id, 'phone', g.phone, 'email', g.email, 'occupation', g.occupation, 'is_primary', sg.is_primary)
                                  order by sg.is_primary desc, g.id) from _student_guardians sg join _guardians g on g.id = sg.guardian_id where sg.student_id = s.id), '[]'::jsonb),
        'address', s.address, 'province', s.province, 'district', s.district, 'sector', s.sector, 'cell', s.cell, 'village', s.village) r
      from _students s
     where s.deleted_at is null and (lower(s.first_name || ' ' || s.last_name) like pat or lower(s.last_name || ' ' || s.first_name) like pat or lower(s.student_code) like pat
        or exists (select 1 from _student_guardians sg join _guardians g on g.id = sg.guardian_id where sg.student_id = s.id and (coalesce(g.phone, '') like pat or regexp_replace(coalesce(g.phone, ''), '\D', '', 'g') like '%' || nullif(regexp_replace(p_q, '\D', '', 'g'), '') || '%' or lower(coalesce(g.first_name, '') || ' ' || coalesce(g.last_name, '')) like pat)))
     order by s.last_name, s.first_name limit 8) q), '[]'::jsonb);
end $$;

-- ───────── 7. add or change a learner (administrators) ─────────
-- p keys: first_name, last_name, gender (F/M), date_of_birth, birthplace, nationality, sdms_code, previous_school, medical_insurance,
--         address, province, district, sector, cell, village, enrollment_date, notes, class_id, year_id,
--         link_student_id (share the family of this learner), force_duplicate (true to add a same-name, same-birthday learner anyway),
--         guardians: [{ id?, relation, first_name, last_name, national_id, phone, email, occupation, is_primary }]
create or replace function _student_save(p_id bigint, p jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  y bigint := _p_year(nullif(p ->> 'year_id', '')::bigint); s _students; sid bigint := p_id; fam bigint; g jsonb; gid bigint; keep bigint[] := '{}';
  v_first text := btrim(coalesce(p ->> 'first_name', '')); v_last text := btrim(coalesce(p ->> 'last_name', '')); v_dob date := nullif(p ->> 'date_of_birth', '')::date;
  v_gender text := nullif(upper(btrim(coalesce(p ->> 'gender', ''))), ''); v_class bigint := nullif(p ->> 'class_id', '')::bigint; link bigint := nullif(p ->> 'link_student_id', '')::bigint;
  n int := 0; primary_set boolean := false; v_name text; removed bigint[];
begin
  if not _is_admin() then raise exception 'NOT_ALLOWED: only an administrator can change learners'; end if;
  if v_first = '' or v_last = '' then raise exception 'INVALID: first name and last name are both required'; end if;
  if v_gender is not null and v_gender not in ('F', 'M') then raise exception 'INVALID: gender must be F or M'; end if;
  if v_dob is not null and (v_dob > current_date or v_dob < date '1985-01-01') then raise exception 'INVALID: check the date of birth'; end if;

  if p_id is not null then select * into s from _students where id = p_id and deleted_at is null; if not found then raise exception 'NOT_FOUND: that learner does not exist'; end if; end if;
  if exists (select 1 from _students x where x.deleted_at is null and x.id is distinct from p_id and lower(x.first_name) = lower(v_first) and lower(x.last_name) = lower(v_last)
               and x.date_of_birth is not distinct from v_dob and v_dob is not null) and coalesce((p ->> 'force_duplicate')::boolean, false) = false then
    raise exception 'DUPLICATE: a learner with this name and date of birth already exists';
  end if;
  if v_class is not null then
    if not exists (select 1 from _class_years where class_id = v_class and year_id = y) then raise exception 'INVALID: that class does not run in this year'; end if;
    if exists (select 1 from _years where id = y and is_locked) then raise exception 'LOCKED: this year is closed, so the class cannot be changed'; end if;
  end if;

  -- family: share a brother's or sister's family, or keep the learner's own
  fam := s.family_id;
  if link is not null then
    select family_id into fam from _students where id = link;
    if fam is null then
      insert into _families (name, address, province, district, sector, cell, village)
        select l.last_name, l.address, l.province, l.district, l.sector, l.cell, l.village from _students l where l.id = link returning id into fam;
      update _families set family_code = 'FAM-' || lpad(fam::text, 4, '0') where id = fam;
      update _students set family_id = fam where id = link;
    end if;
  end if;

  if sid is null then
    insert into _students (student_code, first_name, last_name, gender, date_of_birth, family_id, status)
      values (_p_next_code(), v_first, v_last, v_gender, v_dob, fam, 'Active') returning id into sid;
  end if;
  update _students set
      first_name = v_first, last_name = v_last, gender = v_gender, date_of_birth = v_dob,
      birthplace = nullif(btrim(coalesce(p ->> 'birthplace', '')), ''), nationality = nullif(btrim(coalesce(p ->> 'nationality', '')), ''),
      sdms_code = nullif(btrim(coalesce(p ->> 'sdms_code', '')), ''), previous_school = nullif(btrim(coalesce(p ->> 'previous_school', '')), ''),
      medical_insurance = nullif(btrim(coalesce(p ->> 'medical_insurance', '')), ''),
      address = nullif(btrim(coalesce(p ->> 'address', '')), ''), province = nullif(btrim(coalesce(p ->> 'province', '')), ''), district = nullif(btrim(coalesce(p ->> 'district', '')), ''),
      sector = nullif(btrim(coalesce(p ->> 'sector', '')), ''), cell = nullif(btrim(coalesce(p ->> 'cell', '')), ''), village = nullif(btrim(coalesce(p ->> 'village', '')), ''),
      enrollment_date = coalesce(nullif(p ->> 'enrollment_date', '')::date, enrollment_date, case when p_id is null then current_date end),
      notes = nullif(btrim(coalesce(p ->> 'notes', '')), ''), family_id = coalesce(fam, family_id)
    where id = sid;

  -- parents and guardians. A guardian with an id is an existing person (shared with brothers and sisters): correcting them corrects everyone.
  if p ? 'guardians' and jsonb_typeof(p -> 'guardians') = 'array' then
    for g in select * from jsonb_array_elements(p -> 'guardians') loop
      n := n + 1;
      if btrim(coalesce(g ->> 'first_name', '')) = '' and btrim(coalesce(g ->> 'last_name', '')) = '' and nullif(g ->> 'id', '') is null then continue; end if;
      v_name := btrim(coalesce(g ->> 'first_name', ''));
      if v_name = '' then v_name := btrim(coalesce(g ->> 'last_name', '')); end if;
      gid := nullif(g ->> 'id', '')::bigint;
      if gid is not null then
        update _guardians set first_name = v_name, last_name = nullif(btrim(coalesce(g ->> 'last_name', '')), ''), national_id = nullif(btrim(coalesce(g ->> 'national_id', '')), ''),
               phone = nullif(btrim(coalesce(g ->> 'phone', '')), ''), email = nullif(btrim(coalesce(g ->> 'email', '')), ''), occupation = nullif(btrim(coalesce(g ->> 'occupation', '')), ''),
               family_id = coalesce(family_id, (select family_id from _students where id = sid))
         where id = gid;
        if not found then raise exception 'NOT_FOUND: guardian % does not exist', gid; end if;
      else
        insert into _guardians (family_id, first_name, last_name, national_id, phone, email, occupation)
          values ((select family_id from _students where id = sid), v_name, nullif(btrim(coalesce(g ->> 'last_name', '')), ''), nullif(btrim(coalesce(g ->> 'national_id', '')), ''),
                  nullif(btrim(coalesce(g ->> 'phone', '')), ''), nullif(btrim(coalesce(g ->> 'email', '')), ''), nullif(btrim(coalesce(g ->> 'occupation', '')), '')) returning id into gid;
      end if;
      insert into _student_guardians (student_id, guardian_id, relation, is_primary)
        values (sid, gid, coalesce(nullif(btrim(g ->> 'relation'), ''), 'Guardian'), coalesce((g ->> 'is_primary')::boolean, false))
        on conflict (student_id, guardian_id) do update set relation = excluded.relation, is_primary = excluded.is_primary;
      keep := keep || gid;
      if coalesce((g ->> 'is_primary')::boolean, false) then primary_set := true; end if;
    end loop;
    -- guardians that were taken off this learner; a person nobody is linked to any more is removed
    removed := array(select guardian_id from _student_guardians where student_id = sid and not (guardian_id = any (keep)));
    delete from _student_guardians where student_id = sid and guardian_id = any (removed);
    delete from _guardians gg where gg.id = any (removed) and not exists (select 1 from _student_guardians x where x.guardian_id = gg.id);
    if not primary_set and exists (select 1 from _student_guardians where student_id = sid) then
      update _student_guardians set is_primary = true where student_id = sid and guardian_id = (select guardian_id from _student_guardians where student_id = sid order by case relation when 'Father' then 1 when 'Mother' then 2 else 3 end, guardian_id limit 1);
    end if;
  end if;

  -- class for this year
  if v_class is not null then
    insert into _enrollments (student_id, year_id, class_id, enrolled_on, status) values (sid, y, v_class, coalesce(nullif(p ->> 'enrollment_date', '')::date, current_date), 'active')
      on conflict (student_id, year_id) do update set class_id = excluded.class_id, status = 'active';
  end if;

  return jsonb_build_object('id', sid, 'code', (select student_code from _students where id = sid), 'created', p_id is null);
end $$;

-- ───────── 8. status: transfer out, mark inactive, bring back (administrators) ─────────
create or replace function _student_set_status(p_id bigint, p_status text, p_destination text default null, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare y bigint := _p_year(null);
begin
  if not _is_admin() then raise exception 'NOT_ALLOWED: only an administrator can change a learner''s status'; end if;
  if p_status not in ('Active', 'Transferred', 'Inactive') then raise exception 'INVALID: unknown status'; end if;
  if not exists (select 1 from _students where id = p_id and deleted_at is null) then raise exception 'NOT_FOUND: that learner does not exist'; end if;
  update _students set status = p_status,
      archived_at = case when p_status = 'Active' then null else coalesce(archived_at, current_date) end,
      transfer_destination = case when p_status = 'Transferred' then nullif(btrim(coalesce(p_destination, '')), '') else null end,
      transfer_notes = case when p_status = 'Active' then null else nullif(btrim(coalesce(p_note, '')), '') end
    where id = p_id;
  update _enrollments set status = case when p_status = 'Active' then 'active' else 'left' end where student_id = p_id and year_id = y and status in ('active', 'left');
  return jsonb_build_object('id', p_id, 'status', p_status);
end $$;

-- ───────── 9. remove a learner record (super administrator only; the row is kept, hidden) ─────────
create or replace function _student_remove(p_id bigint, p_reason text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not _is_super() then raise exception 'NOT_ALLOWED: only the super administrator can remove a learner record'; end if;
  if length(btrim(coalesce(p_reason, ''))) < 5 then raise exception 'INVALID: write a short reason'; end if;
  update _students set deleted_at = now(), notes = btrim(coalesce(notes || E'\n', '') || 'Removed: ' || p_reason) where id = p_id and deleted_at is null;
  if not found then raise exception 'NOT_FOUND: that learner does not exist'; end if;
  return jsonb_build_object('id', p_id, 'removed', true);
end $$;

grant execute on function _p_year(bigint), _p_class_name(bigint, bigint), _p_view(), _p_my_classes(bigint), _p_next_code(),
  _students_list(bigint, bigint, text, text, text, text, int, int), _students_options(bigint), _student_get(bigint, bigint), _student_find_family(text),
  _student_save(bigint, jsonb), _student_set_status(bigint, text, text, text), _student_remove(bigint, text) to anon, authenticated;

notify pgrst, 'reload schema';
select 'ok: 012_people' as result;
