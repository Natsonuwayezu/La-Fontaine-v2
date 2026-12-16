-- 013_people_migrate.sql
-- Stage 4b: copy the people from the OLD tables into the clean ones. TEST database only.
-- Run after 012_people.sql, and only once you are happy with the Students page.
-- It READS the old tables (students, families, guardians, class_enrollments) and never changes them.
-- It is safe to run more than once: rows already copied are skipped (they carry the old id).
-- It runs as ONE transaction: if anything fails, nothing is copied. The report at the end shows what happened.
--
-- What it does to the data
--   * gender: Female/Male become F/M
--   * guardians: the old table holds one father row and one mother row PER CHILD. Rows that are clearly the same
--     person become ONE person shared by the brothers and sisters. "Same person" means, in this order:
--       1) the same national ID, else 2) the same relation and the same phone number,
--       3) the same relation, family and name when there is neither an ID nor a phone.
--     Different people are never merged: a different phone or ID keeps them apart.
--   * old per-child extras with no home yet (discounts, the old guardian text columns) are kept in the "legacy" column.
--   * class: 2025-26 comes from class_enrollments. For the active year, an ACTIVE learner's class is students.class_id.
--     A learner who is Inactive or Transferred keeps the class they last had.
--   * records marked deleted in the old table are copied hidden (deleted_at is set).

begin;

-- ───────── families ─────────
insert into _families (old_id, family_code, name, address, notes, legacy)
select f.id, f.family_code, nullif(btrim(f.guardian_name), ''), nullif(btrim(f.address), ''), nullif(btrim(f.notes), ''),
       jsonb_strip_nulls(jsonb_build_object('discount_amount', f.discount_amount, 'discount_type', f.discount_type, 'guardian_name', f.guardian_name,
                                            'guardian_phone', f.guardian_phone, 'guardian_email', f.guardian_email, 'academic_year_id', f.academic_year_id))
  from families f
 where not exists (select 1 from _families x where x.old_id = f.id);

-- ───────── learners ─────────
insert into _students (old_id, student_code, first_name, last_name, gender, date_of_birth, birthplace, nationality, sdms_code, previous_school, medical_insurance, family_id,
                       address, province, district, sector, cell, village, enrollment_date, status, archived_at, transfer_destination, transfer_notes, notes, deleted_at, legacy)
select s.id, s.student_code, btrim(s.first_name), btrim(s.last_name),
       case lower(btrim(coalesce(s.gender, ''))) when 'female' then 'F' when 'f' then 'F' when 'male' then 'M' when 'm' then 'M' end,
       s.date_of_birth, nullif(btrim(s.birthplace), ''), nullif(btrim(s.nationality), ''), nullif(btrim(s.sdms_code), ''), nullif(btrim(s.previous_school), ''), nullif(btrim(s.medical_insurance), ''),
       (select id from _families where old_id = s.family_id),
       nullif(btrim(s.address), ''), nullif(btrim(s.province), ''), nullif(btrim(s.district), ''), nullif(btrim(s.sector), ''), nullif(btrim(s.cell), ''), nullif(btrim(s.village), ''),
       s.enrollment_date, case when s.status in ('Active', 'Transferred', 'Inactive') then s.status else 'Inactive' end, s.archived_at, nullif(btrim(s.transfer_destination), ''), nullif(btrim(s.transfer_notes), ''), nullif(btrim(s.notes), ''),
       case when coalesce(s.is_deleted, false) then coalesce(s.updated_at, now()) end,
       jsonb_strip_nulls(jsonb_build_object('discount_amount', s.discount_amount, 'guardian_name', s.guardian_name, 'guardian_phone', s.guardian_phone, 'guardian_email', s.guardian_email,
                                            'old_class_id', s.class_id, 'academic_year_id', s.academic_year_id))
  from students s
 where not exists (select 1 from _students x where x.old_id = s.id);

-- ───────── guardians: one row per real person ─────────
create temp table _mig_g on commit drop as
select g.id old_id, g.student_code, g.guardian_type, g.first_name, g.last_name, g.national_id, g.phone, g.email, g.occupation, g.employer,
       g.province, g.district, g.sector, g.cell, g.village, g.is_primary, g.is_active, g.notes, g.family_id,
       case when nullif(btrim(coalesce(g.national_id, '')), '') is not null then 'N:' || regexp_replace(g.national_id, '\s', '', 'g')
            when regexp_replace(coalesce(g.phone, ''), '\D', '', 'g') <> '' then 'P:' || g.guardian_type || ':' || regexp_replace(g.phone, '\D', '', 'g')
            else 'F:' || coalesce(g.family_id::text, g.student_code) || ':' || g.guardian_type || ':' || lower(btrim(coalesce(g.first_name, '') || ' ' || coalesce(g.last_name, ''))) end gkey
  from guardians g;

insert into _guardians (family_id, first_name, last_name, national_id, phone, email, occupation, employer, province, district, sector, cell, village, is_active, notes, legacy)
select (select id from _families where old_id = r.family_id), btrim(r.first_name), nullif(btrim(coalesce(r.last_name, '')), ''), nullif(btrim(coalesce(r.national_id, '')), ''), nullif(btrim(coalesce(r.phone, '')), ''),
       nullif(btrim(coalesce(r.email, '')), ''), nullif(btrim(coalesce(r.occupation, '')), ''), nullif(btrim(coalesce(r.employer, '')), ''),
       nullif(btrim(coalesce(r.province, '')), ''), nullif(btrim(coalesce(r.district, '')), ''), nullif(btrim(coalesce(r.sector, '')), ''), nullif(btrim(coalesce(r.cell, '')), ''), nullif(btrim(coalesce(r.village, '')), ''),
       coalesce(r.is_active, true), nullif(btrim(coalesce(r.notes, '')), ''),
       jsonb_build_object('key', r.gkey, 'old_ids', (select jsonb_agg(m.old_id order by m.old_id) from _mig_g m where m.gkey = r.gkey))
  from (select distinct on (gkey) * from _mig_g
         order by gkey, (nullif(btrim(coalesce(national_id, '')), '') is not null) desc, (nullif(btrim(coalesce(phone, '')), '') is not null) desc, (email is not null) desc, old_id) r
 where not exists (select 1 from _guardians x where x.legacy ->> 'key' = r.gkey);

-- who is whose parent
insert into _student_guardians (student_id, guardian_id, relation, is_primary)
select ns.id, ng.id, case lower(m.guardian_type) when 'father' then 'Father' when 'mother' then 'Mother' else initcap(m.guardian_type) end, coalesce(m.is_primary, false)
  from _mig_g m
  join _students ns on ns.student_code = m.student_code
  join _guardians ng on ng.legacy ->> 'key' = m.gkey
on conflict (student_id, guardian_id) do nothing;

-- every learner who has parents gets one main contact (the father when none was marked, else the mother)
update _student_guardians sg set is_primary = true
 where sg.guardian_id = (select x.guardian_id from _student_guardians x where x.student_id = sg.student_id order by case x.relation when 'Father' then 1 when 'Mother' then 2 else 3 end, x.guardian_id limit 1)
   and not exists (select 1 from _student_guardians y where y.student_id = sg.student_id and y.is_primary);

-- ───────── classes: who was in which class, in which year ─────────
-- earlier years, from the old enrolment table
insert into _enrollments (student_id, year_id, class_id, enrolled_on, status)
select ns.id, ce.academic_year_id, ce.class_id, coalesce(ce.enrollment_date, current_date),
       case when ce.academic_year_id = (select id from _years where is_active order by id desc limit 1) then 'active' when ns.status = 'Active' then 'promoted' else 'left' end
  from class_enrollments ce
  join _students ns on ns.old_id = ce.student_id
 where exists (select 1 from _classes c where c.id = ce.class_id) and exists (select 1 from _years y where y.id = ce.academic_year_id) and ns.deleted_at is null
on conflict (student_id, year_id) do nothing;

-- the active year: an active learner's class is students.class_id; a learner added this year who has since left keeps it as "left"
insert into _enrollments (student_id, year_id, class_id, enrolled_on, status)
select ns.id, ay.id, s.class_id, coalesce(s.enrollment_date, current_date), case when s.status = 'Active' then 'active' else 'left' end
  from students s
  join _students ns on ns.old_id = s.id
 cross join (select id from _years where is_active order by id desc limit 1) ay
 where not coalesce(s.is_deleted, false) and exists (select 1 from _classes c where c.id = s.class_id) and (s.status = 'Active' or s.academic_year_id = ay.id)
on conflict (student_id, year_id) do nothing;

-- ───────── report: check these numbers before you trust the copy ─────────
select 'learners  old / new'            as check_name, (select count(*) from students)::text || ' / ' || (select count(*) from _students where old_id is not null)::text as result
union all select 'families  old / new',  (select count(*) from families)::text || ' / ' || (select count(*) from _families where old_id is not null)::text
union all select 'guardian rows (old) became people (new)', (select count(*) from guardians)::text || ' -> ' || (select count(*) from _guardians where legacy ? 'key')::text
union all select 'learner-parent links (old rows / new links)', (select count(*) from guardians)::text || ' / ' || (select count(*) from _student_guardians)::text
union all select 'parents shared by 2 or more learners', (select count(*) from (select guardian_id from _student_guardians group by 1 having count(*) > 1) z)::text
union all select 'learners with no parent at all', (select count(*) from _students s where s.deleted_at is null and not exists (select 1 from _student_guardians x where x.student_id = s.id))::text
union all select 'active learners without a class this year', (select count(*) from _students s where s.status = 'Active' and s.deleted_at is null
                                                            and not exists (select 1 from _enrollments e where e.student_id = s.id and e.year_id = (select id from _years where is_active order by id desc limit 1)))::text
union all select 'enrolments by year', coalesce((select string_agg(y.name || ': ' || n, ', ' order by y.id) from (select year_id, count(*) n from _enrollments group by 1) e join _years y on y.id = e.year_id), 'none')
union all select 'active learners in the SAME class in two years (check promotion)', (select count(*) from _enrollments a join _enrollments b on b.student_id = a.student_id and b.year_id = (select id from _years where is_active order by id desc limit 1)
                                                                                      and a.year_id <> b.year_id and a.class_id = b.class_id and b.status = 'active')::text
union all select 'classes used by an enrolment but not running that year', (select count(*) from _enrollments e where not exists (select 1 from _class_years cy where cy.class_id = e.class_id and cy.year_id = e.year_id))::text
union all select 'gender not recognised', (select count(*) from _students where gender is null and deleted_at is null)::text
union all select 'learners in an unknown status copied as Inactive', (select count(*) from students where status not in ('Active', 'Transferred', 'Inactive'))::text;

commit;
