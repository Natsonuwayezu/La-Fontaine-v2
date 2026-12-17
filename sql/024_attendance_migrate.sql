-- 024_attendance_migrate.sql
-- Stage 8: copy the old attendance (attendance_records) into _attendance. TEST database only. Run after 023_attendance.sql.
-- It READS the old table and never changes it. Safe to run twice: rows already copied are skipped.
-- History goes in as it was, including completed terms (the lock guard is off for this script only).
-- One transaction: if anything fails, nothing is copied. Read the report at the end before you trust the copy.
begin;
select set_config('elf.apply_edit', 'on', true);
alter table _attendance disable trigger _attendance_audit;

insert into _attendance (old_id, year_id, term_id, class_id, student_id, on_date, status, recorded_by, created_at, updated_at)
select ar.id, t.year_id, t.id, ar.class_id, ns.id, ar.attendance_date,
       case lower(ar.status::text) when 'present' then 'present' when 'absent' then 'absent' when 'late' then 'late' when 'excused' then 'excused' end,
       (select u.id from _users u where u.id = coalesce(ar.updated_by, ar.created_by, ar.teacher_id)), coalesce(ar.created_at, now()), coalesce(ar.updated_at, ar.created_at, now())
  from attendance_records ar
  join _students ns on ns.old_id = ar.student_id
  join lateral (select tt.* from _terms tt where tt.id = ar.term_id
                union all select tt.* from _terms tt where ar.term_id is null and ar.attendance_date between tt.start_date and tt.end_date
                limit 1) t on true
 where lower(ar.status::text) in ('present', 'absent', 'late', 'excused')
   and exists (select 1 from _classes c where c.id = ar.class_id)
on conflict do nothing;

alter table _attendance enable trigger _attendance_audit;
select set_config('elf.apply_edit', 'off', true);
commit;

-- ───────── report: check these numbers ─────────
select 'rows  old / new' as check_name, (select count(*) from attendance_records)::text || ' / ' || (select count(*) from _attendance where old_id is not null)::text as result
union all select 'old rows NOT copied (unknown learner, class, term or status)', (select count(*) from attendance_records ar where not exists (select 1 from _attendance x where x.old_id = ar.id))::text
union all select 'by status', coalesce((select string_agg(status || ': ' || n, ', ' order by status) from (select status, count(*) n from _attendance group by 1) z), '-')
union all select 'dates (first / last / days)', coalesce((select min(on_date)::text || ' / ' || max(on_date)::text || ' / ' || count(distinct on_date)::text from _attendance), '-')
union all select 'classes with a register', (select count(distinct class_id) from _attendance)::text
union all select 'learners copied who are not enrolled in that class that year (look at these)', (select count(*) from _attendance a where not exists (select 1 from _enrollments e where e.student_id = a.student_id and e.class_id = a.class_id and e.year_id = a.year_id))::text;
