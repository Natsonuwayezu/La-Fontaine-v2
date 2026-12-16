-- 016_assessments_migrate.sql
-- Stage 5b: copy the old assessments and marks into the new tables. TEST database only. Run after 015_assessments.sql.
-- It READS the old assessments and marks tables and never changes them. Safe to run twice: rows already copied are skipped.
-- Old history is copied as it was, including closed years and locked terms (the guard is switched off for this script only).
-- One transaction: if anything fails, nothing is copied. Read the report at the end before you trust the copy.

begin;
select set_config('elf.apply_edit', 'on', true);           -- history goes in as it was; this lasts only for this script
alter table _assessments disable trigger _assessments_audit;
alter table _marks disable trigger _marks_audit;           -- 14,000 audit lines for a copy would bury the real ones

insert into _assessments (old_id, year_id, term_id, class_id, subject_id, type_id, title, max_score, held_on, is_locked, created_by, created_at)
select a.id, t.year_id, a.term_id, a.class_id, a.subject_id, ty.id, coalesce(nullif(btrim(a.assessment_name), ''), ty.name), a.max_marks,
       coalesce(a."date", a.due_date, a.recorded_at), coalesce(a.is_locked, false), (select u.id from _users u where u.id = coalesce(a.created_by, a.entered_by)), coalesce(a.created_at, now())
  from assessments a
  join _terms t on t.id = a.term_id
  join _assessment_types ty on lower(ty.name) = lower(btrim(a.assessment_type))
 where a.class_id is not null and a.subject_id is not null and a.max_marks > 0 and a.max_marks <= 1000
   and exists (select 1 from _classes c where c.id = a.class_id) and exists (select 1 from _subjects s where s.id = a.subject_id)
   and not exists (select 1 from _assessments x where x.old_id = a.id);

insert into _marks (old_id, assessment_id, student_id, status, score, entered_by, entered_at, updated_at)
select m.id, na.id, ns.id, 'present', m.score, (select u.id from _users u where u.id = m.entered_by), coalesce(m.entered_at, now()), coalesce(m.updated_at, m.entered_at, now())
  from marks m
  join _assessments na on na.old_id = m.assessment_id
  join _students ns on ns.old_id = m.student_id
 where m.score is not null and m.score >= 0 and m.score <= na.max_score
   and not exists (select 1 from _marks x where x.old_id = m.id);

alter table _assessments enable trigger _assessments_audit;
alter table _marks enable trigger _marks_audit;
select set_config('elf.apply_edit', 'off', true);
commit;

-- ───────── report: check these numbers ─────────
select 'assessments  old / new' as check_name, (select count(*) from assessments)::text || ' / ' || (select count(*) from _assessments where old_id is not null)::text as result
union all select 'marks  old / new', (select count(*) from marks)::text || ' / ' || (select count(*) from _marks where old_id is not null)::text
union all select 'old assessments NOT copied (unknown type, bad maximum, missing term/class/subject)', (select count(*) from assessments a where not exists (select 1 from _assessments x where x.old_id = a.id))::text
union all select 'old marks NOT copied (learner missing, score above the maximum)', (select count(*) from marks m where not exists (select 1 from _marks x where x.old_id = m.id))::text
union all select 'by type', coalesce((select string_agg(ty.name || ': ' || n, ', ' order by ty.sort_order) from (select type_id, count(*) n from _assessments group by 1) z join _assessment_types ty on ty.id = z.type_id), 'none')
union all select 'by year', coalesce((select string_agg(y.name || ': ' || n, ', ' order by y.id) from (select year_id, count(*) n from _assessments group by 1) z join _years y on y.id = z.year_id), 'none')
union all select 'locked assessments', (select count(*) from _assessments where is_locked)::text
union all select 'assessments for a class that does not run in that year (set the class up for that year)', (select count(*) from _assessments a where not exists (select 1 from _class_years cy where cy.class_id = a.class_id and cy.year_id = a.year_id))::text
union all select 'marks of a learner who has no enrolment in that class and year', (select count(*) from _marks m join _assessments a on a.id = m.assessment_id
                                                                                    where not exists (select 1 from _enrollments e where e.student_id = m.student_id and e.class_id = a.class_id and e.year_id = a.year_id))::text
union all select 'welcoming tests in a nursery class', (select count(*) from _assessments a join _assessment_types ty on ty.id = a.type_id join _classes c on c.id = a.class_id where ty.kind = 'welcoming' and c.level <> 'Primary')::text;
