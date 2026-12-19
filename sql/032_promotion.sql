-- 032  Promotion and second sitting.
-- Rules per class: a promotion mark (annual %) and a second-sitting pass mark (%). A learner below the promotion mark is
-- registered for the second sitting automatically. The second sitting covers the CORE subjects only, marked as a percentage;
-- each subject's teacher enters the marks. Pass the second sitting = promoted. Fail = repeats the class.
-- Run after 012, 014 and 018. Safe to run twice.
begin;

create table if not exists _promotion_rules (
  year_id        bigint not null references _years(id),
  class_id       bigint not null references _classes(id),
  pass_pct       numeric not null default 50 check (pass_pct between 0 and 100),
  resit_pass_pct numeric not null default 50 check (resit_pass_pct between 0 and 100),
  next_class_id  bigint references _classes(id),
  is_final       boolean not null default false,
  updated_at     timestamptz not null default now(),
  primary key (year_id, class_id)
);
create table if not exists _second_sittings (
  id            bigint generated always as identity primary key,
  year_id       bigint not null references _years(id),
  class_id      bigint not null references _classes(id),
  student_id    bigint not null references _students(id) on delete cascade,
  annual_pct    numeric,
  registered_at timestamptz not null default now(),
  unique (year_id, student_id)
);
create index if not exists _second_sittings_class on _second_sittings (year_id, class_id);
create table if not exists _second_sitting_marks (
  sitting_id bigint not null references _second_sittings(id) on delete cascade,
  profile_id bigint not null references _subject_profiles(id),
  percent    numeric not null check (percent between 0 and 100),
  entered_by bigint,
  entered_at timestamptz not null default now(),
  primary key (sitting_id, profile_id)
);
create table if not exists _promotion_overrides (
  year_id    bigint not null references _years(id),
  student_id bigint not null references _students(id) on delete cascade,
  decision   text not null check (decision in ('promote', 'repeat')),
  reason     text not null,
  set_by     bigint,
  set_at     timestamptz not null default now(),
  primary key (year_id, student_id)
);
create table if not exists _promotion_batches (
  id             bigint generated always as identity primary key,
  from_year_id   bigint not null references _years(id),
  to_year_id     bigint not null references _years(id),
  class_id       bigint not null references _classes(id),
  performed_by   bigint,
  performed_at   timestamptz not null default now(),
  promoted       int not null default 0,
  repeated       int not null default 0,
  graduated      int not null default 0,
  skipped        int not null default 0,
  details        jsonb not null default '{}'::jsonb,
  rolled_back    boolean not null default false,
  rolled_back_by bigint,
  rolled_back_at timestamptz
);
do $$ declare t text; begin
  foreach t in array array['_promotion_rules','_second_sittings','_second_sitting_marks','_promotion_overrides','_promotion_batches'] loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from anon, authenticated', t);
    execute format('drop trigger if exists %I on %I', t || '_audit', t);
    execute format('create trigger %I after insert or update or delete on %I for each row execute function _audit_trigger()', t || '_audit', t);
  end loop;
end $$;
revoke all on sequence _second_sittings_id_seq, _promotion_batches_id_seq from anon, authenticated;

-- ───────── helpers (internal: not callable from the browser) ─────────
create or replace function _ss_profiles(p_year bigint, p_class bigint) returns setof _subject_profiles
language sql stable security definer set search_path = public, extensions as $$
  select p.* from _subject_profiles p
   where p.year_id = p_year and p.is_core
     and p.report_group = (select report_group from _class_years where class_id = p_class and year_id = p_year)
   order by p.sort_order
$$;

create or replace function _promo_ready(p_year bigint, p_class bigint) returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select exists (select 1 from _marks m join _assessments a on a.id = m.assessment_id
                  where a.year_id = p_year and a.class_id = p_class and m.status = 'present' and m.score is not null
                    and a.term_id = (select id from _terms where year_id = p_year order by term_number desc limit 1))
$$;

-- annual % of every active learner of a class (same arithmetic as the Annual register)
create or replace function _promo_annual(p_year bigint, p_class bigint) returns table (student_id bigint, pct numeric)
language sql stable security definer set search_path = public, extensions as $$
  with tm as (select id, term_number from _terms where year_id = p_year),
  tr as (select t.term_number as tn, r.* from tm t cross join lateral _reg_term_rows(p_year, p_class, t.id) r),
  cell as (select tn, student_id, coalesce(test, 0) + coalesce(exam, 0) as tot,
                  (case when test is not null then test_max else 0 end) + (case when exam is not null then exam_max else 0 end) as smax
             from tr where test is not null or exam is not null),
  ann as (select student_id, sum(tot) as tot, sum(smax) as mx from cell group by 1)
  select r.student_id, round(a.tot / a.mx * 100, 1)
    from _reg_roster(p_year, p_class) r join ann a on a.student_id = r.student_id
   where a.mx > 0 and r.status = 'Active'
$$;

create or replace function _promo_rule_defaults(p_year bigint) returns void
language sql volatile security definer set search_path = public, extensions as $$
  insert into _promotion_rules (year_id, class_id, next_class_id, is_final)
  select p_year, c.id, nx.id, nx.id is null
    from _class_years cy join _classes c on c.id = cy.class_id
    left join lateral (select c2.id from _classes c2 where c2.is_active and c2.sort_order > c.sort_order order by c2.sort_order, c2.id limit 1) nx on true
   where cy.year_id = p_year
  on conflict do nothing
$$;

-- register below-mark learners for the second sitting (only once the last term has marks); drop pending ones that now pass
create or replace function _promo_sync(p_year bigint, p_class bigint) returns int
language plpgsql volatile security definer set search_path = public, extensions as $$
declare v_pass numeric; v_n int := 0;
begin
  perform _promo_rule_defaults(p_year);
  if not _promo_ready(p_year, p_class) then return 0; end if;
  select pass_pct into v_pass from _promotion_rules where year_id = p_year and class_id = p_class;
  if v_pass is null then return 0; end if;
  insert into _second_sittings (year_id, class_id, student_id, annual_pct)
  select p_year, p_class, a.student_id, a.pct from _promo_annual(p_year, p_class) a
   where a.pct < v_pass
     and not exists (select 1 from _enrollments e join _years y on y.id = e.year_id where e.student_id = a.student_id
                      and y.start_date > (select start_date from _years where id = p_year))
  on conflict (year_id, student_id) do nothing;
  get diagnostics v_n = row_count;
  update _second_sittings s set annual_pct = a.pct from _promo_annual(p_year, p_class) a
   where s.year_id = p_year and s.class_id = p_class and s.student_id = a.student_id and s.annual_pct is distinct from a.pct;
  delete from _second_sittings s
   where s.year_id = p_year and s.class_id = p_class
     and not exists (select 1 from _second_sitting_marks m where m.sitting_id = s.id)
     and not exists (select 1 from _promo_annual(p_year, p_class) a where a.student_id = s.student_id and a.pct < v_pass)
     and not exists (select 1 from _enrollments e join _years y on y.id = e.year_id where e.student_id = s.student_id
                      and y.start_date > (select start_date from _years where id = p_year));
  return v_n;
end $$;

create or replace function _ss_state(p_year bigint, p_class bigint)
returns table (sitting_id bigint, student_id bigint, annual_pct numeric, n_core int, n_entered int, avg_pct numeric, result text)
language sql stable security definer set search_path = public, extensions as $$
  with prof as (select id from _ss_profiles(p_year, p_class)),
  nc as (select count(*)::int as n from prof),
  rp as (select coalesce((select resit_pass_pct from _promotion_rules where year_id = p_year and class_id = p_class), 50) as v),
  m as (select s.id as sid, count(sm.profile_id)::int as ne, avg(sm.percent) as av
          from _second_sittings s left join _second_sitting_marks sm on sm.sitting_id = s.id and sm.profile_id in (select id from prof)
         where s.year_id = p_year and s.class_id = p_class group by s.id)
  select s.id, s.student_id, s.annual_pct, (select n from nc), m.ne, round(m.av, 1),
         case when (select n from nc) = 0 or m.ne < (select n from nc) then 'waiting' when m.av >= (select v from rp) then 'pass' else 'fail' end
    from _second_sittings s join m on m.sid = s.id where s.year_id = p_year and s.class_id = p_class
$$;

create or replace function _promo_learners(p_year bigint, p_class bigint)
returns table (student_id bigint, code text, name text, gender text, annual_pct numeric, resit_avg numeric, resit_result text, decision text, overridden boolean, override_reason text, applied boolean)
language sql stable security definer set search_path = public, extensions as $$
  with rule as (select pass_pct as pp from _promotion_rules where year_id = p_year and class_id = p_class),
  rdy as (select _promo_ready(p_year, p_class) as ok),
  ss as (select * from _ss_state(p_year, p_class))
  select r.student_id, r.code, r.name, r.gender, a.pct, ss.avg_pct, ss.result,
         case when o.decision is not null then o.decision
              when not (select ok from rdy) then 'waiting_marks'
              when a.pct >= (select pp from rule) then 'promote'
              when ss.result = 'pass' then 'promote_resit'
              when ss.result = 'fail' then 'repeat'
              else 'second_sitting' end,
         o.decision is not null, o.reason,
         exists (select 1 from _enrollments e join _years y on y.id = e.year_id where e.student_id = r.student_id
                  and y.start_date > (select start_date from _years where id = p_year))
    from _reg_roster(p_year, p_class) r
    join _promo_annual(p_year, p_class) a on a.student_id = r.student_id
    left join ss on ss.student_id = r.student_id
    left join _promotion_overrides o on o.year_id = p_year and o.student_id = r.student_id
$$;

revoke all on function _ss_profiles(bigint, bigint), _promo_ready(bigint, bigint), _promo_annual(bigint, bigint), _promo_rule_defaults(bigint),
  _promo_sync(bigint, bigint), _ss_state(bigint, bigint), _promo_learners(bigint, bigint) from public, anon, authenticated;

create or replace function _promo_check(p_edit boolean default false) returns void
language plpgsql stable security definer set search_path = public, extensions as $$
begin
  if p_edit then
    if _role() <> 'super_admin' then raise exception 'NOT_ALLOWED: only the super administrator can change promotion rules or promote a class'; end if;
  elsif _role() not in ('super_admin', 'admin') then raise exception 'NOT_ALLOWED: this page is for administrators'; end if;
end $$;
revoke all on function _promo_check(boolean) from public, anon, authenticated;

-- ───────── Promotion (administrators look; the super administrator decides) ─────────
create or replace function _promo_overview(p_year bigint default null) returns jsonb
language plpgsql volatile security definer set search_path = public, extensions as $$
declare y bigint := _p_year(p_year); v_start date; v_out jsonb; r record;
begin
  perform _promo_check();
  select start_date into v_start from _years where id = y;
  perform _promo_rule_defaults(y);
  for r in select cy.class_id from _class_years cy where cy.year_id = y loop perform _promo_sync(y, r.class_id); end loop;
  select jsonb_build_object(
    'year', jsonb_build_object('id', y, 'name', (select name from _years where id = y)),
    'to_years', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name) order by t.start_date) from _years t where t.start_date > v_start), '[]'::jsonb),
    'years', (select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'active', t.is_active) order by t.start_date desc) from _years t),
    'classes', (select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name) order by c.sort_order, c.id) from _classes c where c.is_active),
    'rows', coalesce((
      select jsonb_agg(x order by x.sort_order, x.id) from (
        select c.id, c.sort_order, _p_class_name(c.id, y) as name, c.level, pr.pass_pct, pr.resit_pass_pct, pr.next_class_id, pr.is_final,
               (select name from _classes where id = pr.next_class_id) as next_name,
               _promo_ready(y, c.id) as ready,
               (select count(*) from _promo_learners(y, c.id)) as size,
               (select count(*) from _promo_learners(y, c.id) l where l.decision in ('promote', 'promote_resit')) as promote,
               (select count(*) from _promo_learners(y, c.id) l where l.decision = 'second_sitting') as resit_waiting,
               (select count(*) from _promo_learners(y, c.id) l where l.decision = 'repeat') as repeat,
               (select count(*) from _promo_learners(y, c.id) l where l.decision = 'waiting_marks') as waiting_marks,
               (select count(*) from _promo_learners(y, c.id) l where l.applied) as applied,
               (select count(*) from _promo_learners(y, c.id) l where not l.applied and l.decision in ('promote', 'promote_resit', 'repeat')) as ready_to_move,
               (select count(*) from _promo_learners(y, c.id) l where l.overridden) as overrides,
               (select jsonb_build_object('id', b.id, 'at', b.performed_at, 'promoted', b.promoted, 'repeated', b.repeated, 'graduated', b.graduated, 'skipped', b.skipped, 'to_year', (select name from _years where id = b.to_year_id))
                  from _promotion_batches b where b.from_year_id = y and b.class_id = c.id and not b.rolled_back order by b.id desc limit 1) as batch
          from _class_years cy join _classes c on c.id = cy.class_id join _promotion_rules pr on pr.year_id = y and pr.class_id = c.id
         where cy.year_id = y) x), '[]'::jsonb),
    'can_edit', _role() = 'super_admin') into v_out;
  return v_out;
end $$;

create or replace function _promo_class(p_year bigint, p_class bigint) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare y bigint := _p_year(p_year);
begin
  perform _promo_check();
  return jsonb_build_object('learners', coalesce((select jsonb_agg(jsonb_build_object('student_id', l.student_id, 'code', l.code, 'name', l.name, 'gender', l.gender,
            'annual_pct', l.annual_pct, 'resit_avg', l.resit_avg, 'resit_result', l.resit_result, 'decision', l.decision, 'overridden', l.overridden, 'override_reason', l.override_reason, 'applied', l.applied)
            order by l.annual_pct desc, l.name) from _promo_learners(y, p_class) l), '[]'::jsonb));
end $$;

create or replace function _promo_rule_save(p_year bigint, p_class bigint, p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public, extensions as $$
declare y bigint := _p_year(p_year); v_pass numeric; v_resit numeric; v_next bigint; v_final boolean;
begin
  perform _promo_check(true);
  if exists (select 1 from _promotion_batches where from_year_id = y and class_id = p_class and not rolled_back) then
    raise exception 'LOCKED: this class has already been promoted. Undo the promotion first.'; end if;
  begin v_pass := replace(coalesce(p->>'pass_pct', ''), ',', '.')::numeric; v_resit := replace(coalesce(p->>'resit_pass_pct', ''), ',', '.')::numeric;
  exception when others then raise exception 'BAD_INPUT: the marks must be numbers'; end;
  if v_pass is null or v_resit is null or v_pass not between 1 and 100 or v_resit not between 1 and 100 then raise exception 'BAD_INPUT: the marks must be between 1 and 100'; end if;
  v_final := coalesce((p->>'is_final')::boolean, false);
  v_next := case when v_final then null else nullif(p->>'next_class_id', '')::bigint end;
  if not v_final and v_next is null then raise exception 'BAD_INPUT: choose the class they move to, or mark this as the last class'; end if;
  perform _promo_rule_defaults(y);
  update _promotion_rules set pass_pct = v_pass, resit_pass_pct = v_resit, next_class_id = v_next, is_final = v_final, updated_at = now() where year_id = y and class_id = p_class;
  perform _promo_sync(y, p_class);
  return jsonb_build_object('ok', true);
end $$;

create or replace function _promo_override_save(p_year bigint, p_student bigint, p_decision text, p_reason text default null) returns jsonb
language plpgsql volatile security definer set search_path = public, extensions as $$
declare y bigint := _p_year(p_year);
begin
  perform _promo_check(true);
  if exists (select 1 from _enrollments e join _years t on t.id = e.year_id where e.student_id = p_student and t.start_date > (select start_date from _years where id = y)) then
    raise exception 'LOCKED: this learner has already been promoted or kept back'; end if;
  if nullif(trim(p_decision), '') is null then delete from _promotion_overrides where year_id = y and student_id = p_student; return jsonb_build_object('ok', true); end if;
  if p_decision not in ('promote', 'repeat') then raise exception 'BAD_INPUT: choose promote or repeat'; end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then raise exception 'BAD_INPUT: write the reason for this decision'; end if;
  insert into _promotion_overrides (year_id, student_id, decision, reason, set_by) values (y, p_student, p_decision, trim(p_reason), _caller_id())
  on conflict (year_id, student_id) do update set decision = excluded.decision, reason = excluded.reason, set_by = excluded.set_by, set_at = now();
  return jsonb_build_object('ok', true);
end $$;

create or replace function _promo_apply(p_year bigint, p_class bigint, p_to_year bigint) returns jsonb
language plpgsql volatile security definer set search_path = public, extensions as $$
declare y bigint := _p_year(p_year); v_start date; v_to_start date; rl _promotion_rules; l record; v_enr bigint; v_oldenr bigint; v_old text;
        v_cname text; v_yname text; v_pro int := 0; v_rep int := 0; v_grad int := 0; v_skip int := 0; v_ids bigint[] := '{}'; v_from bigint[] := '{}'; v_g jsonb := '[]'::jsonb; v_bid bigint; v_missing text[] := '{}';
begin
  perform _promo_check(true);
  select start_date into v_start from _years where id = y; select start_date into v_to_start from _years where id = p_to_year;
  if v_to_start is null or v_to_start <= v_start then raise exception 'BAD_INPUT: choose a year that comes after %', (select name from _years where id = y); end if;
  perform _promo_sync(y, p_class);
  select * into rl from _promotion_rules where year_id = y and class_id = p_class;
  if rl.class_id is null then raise exception 'NOT_FOUND: this class has no rules'; end if;
  v_cname := _p_class_name(p_class, y); v_yname := (select name from _years where id = y);
  if not exists (select 1 from _class_years where class_id = p_class and year_id = p_to_year) and exists (select 1 from _promo_learners(y, p_class) where decision = 'repeat' and not applied) then
    v_missing := v_missing || v_cname; end if;
  if not rl.is_final and not exists (select 1 from _class_years where class_id = rl.next_class_id and year_id = p_to_year) and exists (select 1 from _promo_learners(y, p_class) where decision in ('promote', 'promote_resit') and not applied) then
    v_missing := v_missing || (select name from _classes where id = rl.next_class_id); end if;
  if array_length(v_missing, 1) > 0 then raise exception 'NOT_READY: add % to % in Years & terms first', array_to_string(v_missing, ' and '), (select name from _years where id = p_to_year); end if;
  perform set_config('elf.apply_edit', 'on', true);
  for l in select * from _promo_learners(y, p_class) loop
    if l.applied then continue; end if;
    if l.decision not in ('promote', 'promote_resit', 'repeat') then v_skip := v_skip + 1; continue; end if;
    select id into v_oldenr from _enrollments where student_id = l.student_id and year_id = y order by id desc limit 1;
    if l.decision = 'repeat' then
      insert into _enrollments (student_id, year_id, class_id, status, notes) values (l.student_id, p_to_year, p_class, 'active', 'Repeating ' || v_cname || ' (' || v_yname || ')') returning id into v_enr;
      v_ids := v_ids || v_enr; v_rep := v_rep + 1;
    elsif rl.is_final then
      select notes into v_old from _students where id = l.student_id;
      update _students set status = 'Inactive', notes = trim(both E'\n' from coalesce(notes, '') || E'\nGraduated from ' || v_cname || ' (' || v_yname || ')') where id = l.student_id;
      v_g := v_g || jsonb_build_object('id', l.student_id, 'notes', v_old);
      if v_oldenr is not null then update _enrollments set status = 'promoted' where id = v_oldenr; v_from := v_from || v_oldenr; end if;
      v_grad := v_grad + 1;
    else
      insert into _enrollments (student_id, year_id, class_id, status, notes) values (l.student_id, p_to_year, rl.next_class_id, 'active', 'Promoted from ' || v_cname || ' (' || v_yname || ')') returning id into v_enr;
      v_ids := v_ids || v_enr; v_pro := v_pro + 1;
      if v_oldenr is not null then update _enrollments set status = 'promoted' where id = v_oldenr; v_from := v_from || v_oldenr; end if;
    end if;
  end loop;
  if v_pro + v_rep + v_grad = 0 then raise exception 'NOTHING: no learner of % is ready to move yet', v_cname; end if;
  insert into _promotion_batches (from_year_id, to_year_id, class_id, performed_by, promoted, repeated, graduated, skipped, details)
  values (y, p_to_year, p_class, _caller_id(), v_pro, v_rep, v_grad, v_skip, jsonb_build_object('enrollments', to_jsonb(v_ids), 'from_enrollments', to_jsonb(v_from), 'graduated', v_g, 'class', v_cname)) returning id into v_bid;
  return jsonb_build_object('ok', true, 'batch', v_bid, 'promoted', v_pro, 'repeated', v_rep, 'graduated', v_grad, 'skipped', v_skip);
end $$;

create or replace function _promo_rollback(p_batch bigint) returns jsonb
language plpgsql volatile security definer set search_path = public, extensions as $$
declare b _promotion_batches; v_students bigint[]; g jsonb;
begin
  perform _promo_check(true);
  select * into b from _promotion_batches where id = p_batch;
  if b.id is null then raise exception 'NOT_FOUND: promotion not found'; end if;
  if b.rolled_back then raise exception 'LOCKED: this promotion was already undone'; end if;
  select coalesce(array_agg(student_id), '{}') into v_students from _enrollments where id in (select (jsonb_array_elements_text(b.details->'enrollments'))::bigint);
  if exists (select 1 from _fees where year_id = b.to_year_id and student_id = any (v_students)) then
    raise exception 'BLOCKED: fees already exist for these learners in %. Remove them first.', (select name from _years where id = b.to_year_id); end if;
  perform set_config('elf.apply_edit', 'on', true);
  delete from _enrollments where id in (select (jsonb_array_elements_text(b.details->'enrollments'))::bigint);
  update _enrollments set status = 'active' where id in (select (jsonb_array_elements_text(coalesce(b.details->'from_enrollments', '[]'::jsonb)))::bigint);
  for g in select * from jsonb_array_elements(b.details->'graduated') loop
    update _students set status = 'Active', notes = g->>'notes' where id = (g->>'id')::bigint;
  end loop;
  update _promotion_batches set rolled_back = true, rolled_back_by = _caller_id(), rolled_back_at = now() where id = p_batch;
  return jsonb_build_object('ok', true);
end $$;

-- ───────── Second sitting (each subject teacher enters; administrators look) ─────────
create or replace function _ss_access(p_year bigint, p_class bigint) returns text
language plpgsql stable security definer set search_path = public, extensions as $$
begin
  if _role() in ('super_admin', 'admin') then return _role(); end if;
  if _role() = 'teacher' and (exists (select 1 from _teaching where year_id = p_year and class_id = p_class and teacher_id = _caller_id())
       or exists (select 1 from _class_years where year_id = p_year and class_id = p_class and teacher_id = _caller_id())) then return 'teacher'; end if;
  raise exception 'NOT_ALLOWED: this class is not assigned to you';
end $$;
revoke all on function _ss_access(bigint, bigint) from public, anon, authenticated;

create or replace function _ss_can_edit(p_year bigint, p_class bigint, p_profile bigint) returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select case when _role() = 'super_admin' then true
              when _role() = 'teacher' then exists (select 1 from _teaching t join _subject_profiles p on p.id = p_profile
                       where t.year_id = p_year and t.class_id = p_class and t.teacher_id = _caller_id() and t.subject_id = any (p.source_subject_ids))
              else false end
$$;
revoke all on function _ss_can_edit(bigint, bigint, bigint) from public, anon, authenticated;

create or replace function _ss_options(p_year bigint default null) returns jsonb
language plpgsql volatile security definer set search_path = public, extensions as $$
declare y bigint := _p_year(p_year); r record;
begin
  if _role() not in ('super_admin', 'admin', 'teacher') then raise exception 'NOT_ALLOWED: this page is for teachers and administrators'; end if;
  for r in select cy.class_id from _class_years cy where cy.year_id = y loop
    begin perform _ss_access(y, r.class_id); perform _promo_sync(y, r.class_id); exception when others then null; end;
  end loop;
  return jsonb_build_object('year', jsonb_build_object('id', y, 'name', (select name from _years where id = y)),
    'years', (select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'active', t.is_active) order by t.start_date desc) from _years t),
    'classes', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', _p_class_name(c.id, y), 'count', n.n, 'waiting', n.w, 'ready', _promo_ready(y, c.id)) order by c.sort_order, c.id)
        from _class_years cy join _classes c on c.id = cy.class_id
        cross join lateral (select count(*) as n, count(*) filter (where s.result = 'waiting') as w from _ss_state(y, c.id) s) n
        where cy.year_id = y and (_role() <> 'teacher' or exists (select 1 from _teaching t where t.year_id = y and t.class_id = c.id and t.teacher_id = _caller_id())
                                   or cy.teacher_id = _caller_id())), '[]'::jsonb));
end $$;

create or replace function _ss_sheet(p_year bigint, p_class bigint) returns jsonb
language plpgsql volatile security definer set search_path = public, extensions as $$
declare y bigint := _p_year(p_year); rl _promotion_rules;
begin
  perform _ss_access(y, p_class);
  perform _promo_sync(y, p_class);
  select * into rl from _promotion_rules where year_id = y and class_id = p_class;
  return jsonb_build_object(
    'class', jsonb_build_object('id', p_class, 'name', _p_class_name(p_class, y)), 'year', (select name from _years where id = y),
    'pass_pct', rl.pass_pct, 'resit_pass_pct', rl.resit_pass_pct, 'ready', _promo_ready(y, p_class),
    'profiles', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.display_name, 'can_edit', _ss_can_edit(y, p_class, p.id)) order by p.sort_order) from _ss_profiles(y, p_class) p), '[]'::jsonb),
    'learners', coalesce((select jsonb_agg(jsonb_build_object('sitting_id', s.sitting_id, 'student_id', s.student_id, 'code', r.code, 'name', r.name, 'gender', r.gender, 'annual_pct', s.annual_pct,
        'marks', coalesce((select jsonb_object_agg(sm.profile_id::text, sm.percent) from _second_sitting_marks sm where sm.sitting_id = s.sitting_id), '{}'::jsonb),
        'n_core', s.n_core, 'n_entered', s.n_entered, 'avg', s.avg_pct, 'result', s.result,
        'applied', exists (select 1 from _enrollments e join _years t on t.id = e.year_id where e.student_id = s.student_id and t.start_date > (select start_date from _years where id = y)))
        order by r.name) from _ss_state(y, p_class) s join _reg_roster(y, p_class) r on r.student_id = s.student_id), '[]'::jsonb));
end $$;

create or replace function _ss_mark_save(p_sitting bigint, p_profile bigint, p_percent text) returns jsonb
language plpgsql volatile security definer set search_path = public, extensions as $$
declare s _second_sittings; v numeric; st record;
begin
  select * into s from _second_sittings where id = p_sitting;
  if s.id is null then raise exception 'NOT_FOUND: this learner is not registered for the second sitting'; end if;
  perform _ss_access(s.year_id, s.class_id);
  if not exists (select 1 from _ss_profiles(s.year_id, s.class_id) p where p.id = p_profile) then raise exception 'BAD_INPUT: second sitting covers core subjects only'; end if;
  if not _ss_can_edit(s.year_id, s.class_id, p_profile) then raise exception 'NOT_ALLOWED: only the teacher of this subject enters these marks'; end if;
  if exists (select 1 from _enrollments e join _years t on t.id = e.year_id where e.student_id = s.student_id and t.start_date > (select start_date from _years where id = s.year_id)) then
    raise exception 'LOCKED: this learner has already been promoted or kept back'; end if;
  if nullif(trim(coalesce(p_percent, '')), '') is null then
    delete from _second_sitting_marks where sitting_id = p_sitting and profile_id = p_profile;
  else
    begin v := replace(trim(p_percent), ',', '.')::numeric; exception when others then raise exception 'BAD_INPUT: write the mark as a number'; end;
    if v < 0 or v > 100 then raise exception 'BAD_INPUT: the mark is a percentage from 0 to 100'; end if;
    insert into _second_sitting_marks (sitting_id, profile_id, percent, entered_by) values (p_sitting, p_profile, round(v, 1), _caller_id())
    on conflict (sitting_id, profile_id) do update set percent = excluded.percent, entered_by = excluded.entered_by, entered_at = now();
  end if;
  select * into st from _ss_state(s.year_id, s.class_id) x where x.sitting_id = p_sitting;
  return jsonb_build_object('ok', true, 'avg', st.avg_pct, 'result', st.result, 'n_entered', st.n_entered, 'n_core', st.n_core);
end $$;

grant execute on function _promo_overview(bigint), _promo_class(bigint, bigint), _promo_rule_save(bigint, bigint, jsonb), _promo_override_save(bigint, bigint, text, text),
  _promo_apply(bigint, bigint, bigint), _promo_rollback(bigint), _ss_options(bigint), _ss_sheet(bigint, bigint), _ss_mark_save(bigint, bigint, text) to anon, authenticated;

commit;
notify pgrst, 'reload schema';
select 'ok: 032_promotion' as result;
