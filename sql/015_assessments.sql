-- 015_assessments.sql
-- Stage 5b: assessments (tests, quizzes, exams) and the marks learners get in them. TEST database only.
-- Run after 014_teaching.sql. Nothing is copied here: 016_assessments_migrate.sql copies the old marks.
--   * _assessment_types: Quiz, Assignment, Mid-term, Exam, Final Exam, Welcoming Test. "kind" decides the register column:
--       test = test column, exam = exam column, welcoming = left out of registers and term reports (own report, primary only).
--   * _assessments: one test for one class and subject in a term, with its maximum.
--   * _marks: one row per learner and assessment. A learner can be present (with a score), absent or excused (no score).
--   * Both tables are protected by the locked-data guard from 009: a term that is not active, completed, locked or in a closed year
--     refuses changes; a locked assessment refuses changes too. Corrections then go through Approvals.
--   * Teachers create assessments and enter marks only for the class and subject assigned to them (014). Administrators review,
--     they do not enter. The super administrator can do everything.

begin;

-- ───────── 1. types ─────────
create table if not exists _assessment_types (
  id smallserial primary key,
  code text not null unique,
  name text not null unique,
  kind text not null check (kind in ('test', 'exam', 'welcoming')),
  primary_only boolean not null default false,
  sort_order int not null default 0,
  is_active boolean not null default true
);
insert into _assessment_types (code, name, kind, primary_only, sort_order) values
  ('quiz', 'Quiz', 'test', false, 1), ('assignment', 'Assignment', 'test', false, 2), ('midterm', 'Mid-term', 'test', false, 3),
  ('exam', 'Exam', 'exam', false, 4), ('final', 'Final Exam', 'exam', false, 5), ('welcoming', 'Welcoming Test', 'welcoming', true, 6)
on conflict (code) do nothing;
alter table _assessment_types enable row level security;
revoke all on _assessment_types from anon, authenticated;

-- ───────── 2. assessments and marks ─────────
create table if not exists _assessments (
  id bigserial primary key,
  year_id bigint not null references _years(id),
  term_id bigint not null references _terms(id),
  class_id bigint not null references _classes(id),
  subject_id bigint not null references _subjects(id),
  type_id smallint not null references _assessment_types(id),
  title text not null,
  max_score numeric(7, 2) not null check (max_score > 0 and max_score <= 1000),
  held_on date,
  is_locked boolean not null default false,
  locked_by bigint references _users(id),
  notes text,
  created_by bigint references _users(id),
  old_id bigint unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists _assessments_find on _assessments (year_id, term_id, class_id, subject_id);

create table if not exists _marks (
  id bigserial primary key,
  assessment_id bigint not null references _assessments(id) on delete cascade,
  student_id bigint not null references _students(id),
  status text not null default 'present' check (status in ('present', 'absent', 'excused')),
  score numeric(7, 2) check (score >= 0),
  entered_by bigint references _users(id),
  entered_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  old_id bigint unique,
  unique (assessment_id, student_id),
  check ((status = 'present' and score is not null) or (status <> 'present' and score is null))
);
create index if not exists _marks_student on _marks (student_id);

alter table _assessments enable row level security;
alter table _marks enable row level security;
revoke all on _assessments, _marks from anon, authenticated;
revoke all on sequence _assessments_id_seq, _marks_id_seq from anon, authenticated;

-- ───────── 3. guards and audit ─────────
create or replace function _guard_locked_marks() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare a _assessments; v_why text;
begin
  if coalesce(current_setting('elf.apply_edit', true), 'off') = 'on' then return coalesce(NEW, OLD); end if;
  select * into a from _assessments where id = coalesce(NEW.assessment_id, OLD.assessment_id);
  if not found then return coalesce(NEW, OLD); end if;
  v_why := _lock_reason(a.year_id, a.term_id);
  if v_why is null and a.is_locked then v_why := 'This assessment is locked.'; end if;
  if v_why is not null then raise exception 'LOCKED: %', v_why; end if;
  return coalesce(NEW, OLD);
end $$;

drop trigger if exists _assessments_guard on _assessments;
create trigger _assessments_guard before insert or update or delete on _assessments for each row execute function _guard_locked('term_id', 'is_locked');
drop trigger if exists _marks_guard on _marks;
create trigger _marks_guard before insert or update or delete on _marks for each row execute function _guard_locked_marks();
drop trigger if exists _assessments_touch on _assessments;
create trigger _assessments_touch before update on _assessments for each row execute function _touch_updated_at();
drop trigger if exists _marks_touch on _marks;
create trigger _marks_touch before update on _marks for each row execute function _touch_updated_at();
drop trigger if exists _assessments_audit on _assessments;
create trigger _assessments_audit after insert or update or delete on _assessments for each row execute function _audit_trigger();
drop trigger if exists _marks_audit on _marks;
create trigger _marks_audit after insert or update or delete on _marks for each row execute function _audit_trigger();

-- ───────── 4. who may do what ─────────
-- enter marks / create assessments: the super administrator, or the teacher assigned to this class and subject in this year
create or replace function _a_can_enter(p_class bigint, p_subject bigint, p_year bigint) returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select case _role()
           when 'super_admin' then true
           when 'teacher' then exists (select 1 from _teaching t where t.year_id = p_year and t.class_id = p_class and t.subject_id = p_subject and t.teacher_id = _caller_id())
           else false end
$$;

-- who may even look: administrators see everything, a teacher sees what she teaches or her own class
create or replace function _a_can_view(p_class bigint, p_subject bigint, p_year bigint) returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select case _role()
           when 'super_admin' then true
           when 'admin' then true
           when 'teacher' then _a_can_enter(p_class, p_subject, p_year)
                               or exists (select 1 from _class_years cy where cy.class_id = p_class and cy.year_id = p_year and cy.teacher_id = _caller_id())
           else false end
$$;

-- the learners an assessment is for: enrolled in the class that year (not left), plus anybody who already has a mark
create or replace function _a_learners(p_assessment bigint) returns table (student_id bigint)
language sql stable security definer set search_path = public, extensions as $$
  select e.student_id from _assessments a join _enrollments e on e.class_id = a.class_id and e.year_id = a.year_id and e.status <> 'left'
    join _students s on s.id = e.student_id and s.deleted_at is null where a.id = p_assessment
  union
  select m.student_id from _marks m where m.assessment_id = p_assessment
$$;

-- ───────── 5. what the pages need to start ─────────
create or replace function _assess_options(p_year bigint default null) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare y bigint := _p_year(p_year); r text := _role(); me bigint := _caller_id();
begin
  if r not in ('super_admin', 'admin', 'teacher') then raise exception 'NOT_ALLOWED: this page is for teachers and administrators'; end if;
  return jsonb_build_object(
    'role', r, 'can_enter', r in ('super_admin', 'teacher'),
    'year', (select jsonb_build_object('id', id, 'name', name, 'locked', is_locked, 'active', is_active) from _years where id = y),
    'years', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'active', is_active) order by id desc) from _years), '[]'::jsonb),
    'terms', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'number', t.term_number, 'status', t.status, 'locked', t.is_locked, 'reason', _lock_reason(t.year_id, t.id)) order by t.term_number)
                         from _terms t where t.year_id = y), '[]'::jsonb),
    'types', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'kind', kind, 'primary_only', primary_only) order by sort_order) from _assessment_types where is_active), '[]'::jsonb),
    -- class and subject pairs this person can open: all for administrators, her own assignments for a teacher
    'pairs', coalesce((
      select jsonb_agg(jsonb_build_object('class_id', c.id, 'class_name', _p_class_name(c.id, y), 'level', c.level, 'subject_id', s.id, 'subject_name', s.name, 'can_enter', _a_can_enter(c.id, s.id, y)) order by c.sort_order, s.sort_order)
        from _classes c join _class_years cy on cy.class_id = c.id and cy.year_id = y
        join _subjects s on s.is_active and s.level = c.level
       where c.is_active and _a_can_view(c.id, s.id, y)), '[]'::jsonb));
end $$;

create or replace function _assess_list(p_year bigint default null, p_term bigint default null, p_class bigint default null, p_subject bigint default null, p_type smallint default null)
returns jsonb language plpgsql stable security definer set search_path = public, extensions as $$
declare y bigint := _p_year(p_year); res jsonb;
begin
  if _role() not in ('super_admin', 'admin', 'teacher') then raise exception 'NOT_ALLOWED: this page is for teachers and administrators'; end if;
  select coalesce(jsonb_agg(obj order by held desc nulls last, id desc), '[]'::jsonb) into res from (
    select a.id, a.held_on held, jsonb_build_object(
        'id', a.id, 'title', a.title, 'term_id', a.term_id, 'term_name', t.name, 'class_id', a.class_id, 'class_name', _p_class_name(a.class_id, a.year_id),
        'subject_id', a.subject_id, 'subject_name', s.name, 'type_id', a.type_id, 'type_name', ty.name, 'kind', ty.kind, 'max_score', a.max_score, 'held_on', a.held_on,
        'is_locked', a.is_locked, 'lock_reason', coalesce(_lock_reason(a.year_id, a.term_id), case when a.is_locked then 'This assessment is locked.' end),
        'can_enter', _a_can_enter(a.class_id, a.subject_id, a.year_id),
        'entered', (select count(*) from _marks m where m.assessment_id = a.id),
        'total', (select count(*) from _a_learners(a.id)),
        'average', (select round(avg(m.score) / a.max_score * 100, 1) from _marks m where m.assessment_id = a.id and m.status = 'present')) obj
      from _assessments a join _terms t on t.id = a.term_id join _subjects s on s.id = a.subject_id join _assessment_types ty on ty.id = a.type_id
     where a.year_id = y and (p_term is null or a.term_id = p_term) and (p_class is null or a.class_id = p_class) and (p_subject is null or a.subject_id = p_subject)
       and (p_type is null or a.type_id = p_type) and _a_can_view(a.class_id, a.subject_id, a.year_id)
     order by a.held_on desc nulls last, a.id desc limit 400) x;
  return res;
end $$;

-- ───────── 6. create, change, lock and delete an assessment ─────────
create or replace function _assess_save(p_id bigint, p jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare a _assessments; t _terms; ty _assessment_types; c _classes; v_term bigint := nullif(p ->> 'term_id', '')::bigint; v_class bigint := nullif(p ->> 'class_id', '')::bigint;
        v_subject bigint := nullif(p ->> 'subject_id', '')::bigint; v_type smallint := nullif(p ->> 'type_id', '')::smallint; v_max numeric := nullif(p ->> 'max_score', '')::numeric;
        v_title text := btrim(coalesce(p ->> 'title', '')); v_date date := nullif(p ->> 'held_on', '')::date; sid bigint := p_id; hi numeric;
begin
  if _role() = 'admin' then raise exception 'NOT_ALLOWED: administrators review marks; they do not create assessments'; end if;
  if p_id is not null then
    select * into a from _assessments where id = p_id; if not found then raise exception 'NOT_FOUND: that assessment does not exist'; end if;
    v_term := coalesce(v_term, a.term_id); v_class := coalesce(v_class, a.class_id); v_subject := coalesce(v_subject, a.subject_id); v_type := coalesce(v_type, a.type_id);
    if exists (select 1 from _marks where assessment_id = p_id) and (v_term <> a.term_id or v_class <> a.class_id or v_subject <> a.subject_id) then
      raise exception 'INVALID: marks are already entered, so the term, class and subject cannot change'; end if;
  end if;
  select * into t from _terms where id = v_term; if not found then raise exception 'INVALID: choose a term'; end if;
  select * into c from _classes where id = v_class; if not found then raise exception 'INVALID: choose a class'; end if;
  select * into ty from _assessment_types where id = v_type and is_active; if not found then raise exception 'INVALID: choose the type of assessment'; end if;
  if not exists (select 1 from _subjects where id = v_subject and is_active) then raise exception 'INVALID: choose a subject'; end if;
  if not exists (select 1 from _class_years where class_id = v_class and year_id = t.year_id) then raise exception 'INVALID: that class does not run in %', (select name from _years where id = t.year_id); end if;
  if not _a_can_enter(v_class, v_subject, t.year_id) then raise exception 'NOT_ALLOWED: you are not assigned to teach this subject in this class'; end if;
  if ty.primary_only and c.level <> 'Primary' then raise exception 'INVALID: a % is only for primary classes', ty.name; end if;
  if v_max is null or v_max <= 0 or v_max > 1000 then raise exception 'INVALID: the maximum mark must be more than 0'; end if;
  if v_title = '' then v_title := ty.name; end if;
  if p_id is not null then
    select max(score) into hi from _marks where assessment_id = p_id;
    if hi is not null and v_max < hi then raise exception 'INVALID: a learner already has % out of this test, so the maximum cannot be lower than that', hi; end if;
    update _assessments set term_id = v_term, year_id = t.year_id, class_id = v_class, subject_id = v_subject, type_id = v_type, title = v_title, max_score = v_max, held_on = v_date, notes = nullif(btrim(coalesce(p ->> 'notes', '')), '') where id = p_id;
  else
    insert into _assessments (year_id, term_id, class_id, subject_id, type_id, title, max_score, held_on, notes, created_by)
      values (t.year_id, v_term, v_class, v_subject, v_type, v_title, v_max, v_date, nullif(btrim(coalesce(p ->> 'notes', '')), ''), _caller_id()) returning id into sid;
  end if;
  return jsonb_build_object('id', sid, 'created', p_id is null);
end $$;

create or replace function _assess_delete(p_id bigint) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare a _assessments;
begin
  select * into a from _assessments where id = p_id; if not found then raise exception 'NOT_FOUND: that assessment does not exist'; end if;
  if not _a_can_enter(a.class_id, a.subject_id, a.year_id) then raise exception 'NOT_ALLOWED: you cannot delete this assessment'; end if;
  if exists (select 1 from _marks where assessment_id = p_id) then raise exception 'INVALID: marks are already entered. Clear them first, or ask the super administrator.'; end if;
  delete from _assessments where id = p_id;
  return jsonb_build_object('id', p_id, 'removed', true);
end $$;

-- lock = finished, no more changes. The owner or the super administrator can lock; only the super administrator can unlock.
create or replace function _assess_set_lock(p_id bigint, p_lock boolean) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare a _assessments; v_why text;
begin
  select * into a from _assessments where id = p_id; if not found then raise exception 'NOT_FOUND: that assessment does not exist'; end if;
  if not _a_can_enter(a.class_id, a.subject_id, a.year_id) then raise exception 'NOT_ALLOWED: you cannot lock this assessment'; end if;
  if not p_lock and _role() <> 'super_admin' then raise exception 'NOT_ALLOWED: only the super administrator can unlock an assessment'; end if;
  v_why := _lock_reason(a.year_id, a.term_id);
  if v_why is not null then raise exception 'LOCKED: %', v_why; end if;
  perform set_config('elf.apply_edit', 'on', true);
  update _assessments set is_locked = p_lock, locked_by = case when p_lock then _caller_id() end where id = p_id;
  perform set_config('elf.apply_edit', 'off', true);
  return jsonb_build_object('id', p_id, 'is_locked', p_lock);
end $$;

-- ───────── 7. the marks sheet: one assessment, every learner ─────────
create or replace function _marks_sheet(p_assessment bigint) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare a _assessments; why text; res jsonb;
begin
  select * into a from _assessments where id = p_assessment; if not found then raise exception 'NOT_FOUND: that assessment does not exist'; end if;
  if not _a_can_view(a.class_id, a.subject_id, a.year_id) then raise exception 'NOT_ALLOWED: this assessment is not in one of your classes'; end if;
  why := coalesce(_lock_reason(a.year_id, a.term_id), case when a.is_locked then 'This assessment is locked.' end);
  select jsonb_build_object(
    'assessment', jsonb_build_object('id', a.id, 'title', a.title, 'max_score', a.max_score, 'held_on', a.held_on, 'is_locked', a.is_locked, 'term_id', a.term_id,
        'term_name', (select name from _terms where id = a.term_id), 'class_id', a.class_id, 'class_name', _p_class_name(a.class_id, a.year_id), 'subject_id', a.subject_id,
        'subject_name', (select name from _subjects where id = a.subject_id), 'type_name', (select name from _assessment_types where id = a.type_id), 'year_id', a.year_id),
    'can_enter', _a_can_enter(a.class_id, a.subject_id, a.year_id) and why is null, 'can_view_only', not _a_can_enter(a.class_id, a.subject_id, a.year_id), 'lock_reason', why,
    'learners', coalesce((
      select jsonb_agg(jsonb_build_object('student_id', s.id, 'code', s.student_code, 'name', s.last_name || ' ' || s.first_name, 'gender', s.gender, 'student_status', s.status,
                                          'mark_status', m.status, 'score', m.score,
                                          'in_class', exists (select 1 from _enrollments e where e.student_id = s.id and e.class_id = a.class_id and e.year_id = a.year_id and e.status <> 'left'))
                       order by s.last_name, s.first_name, s.id)
        from _a_learners(a.id) l join _students s on s.id = l.student_id left join _marks m on m.assessment_id = a.id and m.student_id = s.id), '[]'::jsonb)
  ) into res;
  return res;
end $$;

-- p_rows: [{ student_id, status: present|absent|excused, score }]. A present learner with an empty score clears the mark.
create or replace function _marks_save(p_assessment bigint, p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare a _assessments; r jsonb; sid bigint; st text; sc numeric; saved int := 0; cleared int := 0; why text; me bigint := _caller_id();
begin
  select * into a from _assessments where id = p_assessment; if not found then raise exception 'NOT_FOUND: that assessment does not exist'; end if;
  if not _a_can_enter(a.class_id, a.subject_id, a.year_id) then raise exception 'NOT_ALLOWED: you are not assigned to teach this subject in this class'; end if;
  why := coalesce(_lock_reason(a.year_id, a.term_id), case when a.is_locked then 'This assessment is locked.' end);
  if why is not null then raise exception 'LOCKED: %', why; end if;
  if jsonb_typeof(p_rows) <> 'array' then raise exception 'INVALID: nothing to save'; end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    sid := (r ->> 'student_id')::bigint; st := coalesce(nullif(r ->> 'status', ''), 'present'); sc := nullif(r ->> 'score', '')::numeric;
    if st not in ('present', 'absent', 'excused') then raise exception 'INVALID: unknown status %', st; end if;
    if not exists (select 1 from _a_learners(p_assessment) l where l.student_id = sid) then raise exception 'INVALID: that learner is not in this class'; end if;
    if st = 'present' and sc is null then
      delete from _marks where assessment_id = p_assessment and student_id = sid; cleared := cleared + 1; continue;
    end if;
    if st <> 'present' then sc := null;
    else
      if sc < 0 then raise exception 'INVALID: a mark cannot be below 0'; end if;
      if sc > a.max_score then raise exception 'INVALID: % is more than the maximum of %', sc, a.max_score; end if;
      sc := round(sc, 2);
    end if;
    insert into _marks (assessment_id, student_id, status, score, entered_by) values (p_assessment, sid, st, sc, me)
      on conflict (assessment_id, student_id) do update set status = excluded.status, score = excluded.score, entered_by = me, entered_at = now();
    saved := saved + 1;
  end loop;
  return jsonb_build_object('saved', saved, 'cleared', cleared, 'entered', (select count(*) from _marks where assessment_id = p_assessment), 'total', (select count(*) from _a_learners(p_assessment)));
end $$;

grant execute on function _a_can_enter(bigint, bigint, bigint), _a_can_view(bigint, bigint, bigint), _a_learners(bigint), _assess_options(bigint), _assess_list(bigint, bigint, bigint, bigint, smallint),
  _assess_save(bigint, jsonb), _assess_delete(bigint), _assess_set_lock(bigint, boolean), _marks_sheet(bigint), _marks_save(bigint, jsonb) to anon, authenticated;

commit;
notify pgrst, 'reload schema';
select 'ok: 015_assessments' as result, (select count(*) from _assessment_types) as types;
