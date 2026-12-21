-- 040  Timetable builder: the rules, the number of lessons per week for each class and subject, and the homework row.
-- The builder page reads the teacher assignments you already keep (014), so nothing is typed twice.
-- Run after 014 and 036. Safe to run twice. Nothing in the existing timetable is changed until you save from the builder.
begin;

create table if not exists _tt_rules (
  year_id    bigint primary key references _years(id),
  config     jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by bigint
);
create table if not exists _tt_quota (
  year_id    bigint not null references _years(id),
  class_id   bigint not null references _classes(id),
  subject_id bigint not null references _subjects(id),
  periods    smallint not null check (periods between 0 and 20),
  updated_at timestamptz not null default now(),
  primary key (year_id, class_id, subject_id)
);
create table if not exists _tt_homework (
  id         bigint generated always as identity primary key,
  year_id    bigint not null references _years(id),
  class_id   bigint not null references _classes(id),
  day        smallint not null check (day between 1 and 6),
  idx        smallint not null check (idx between 1 and 4),
  subject_id bigint not null references _subjects(id),
  teacher_id bigint references _users(id),
  unique (year_id, class_id, day, idx)
);
alter table _tt_rules enable row level security;  revoke all on _tt_rules from anon, authenticated;
alter table _tt_quota enable row level security;  revoke all on _tt_quota from anon, authenticated;
alter table _tt_homework enable row level security; revoke all on _tt_homework from anon, authenticated;
revoke all on sequence _tt_homework_id_seq from anon, authenticated;

-- The school's usual rules, taken from the standalone timetable file. Every part can be changed on the page.
create or replace function _tt_default_config() returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare
  lower_ids jsonb := coalesce((select jsonb_agg(id order by id) from _classes where upper(name) in ('PRIMARY 1A','PRIMARY 1B','PRIMARY 2','PRIMARY 3')), '[]'::jsonb);
  creative  bigint := (select id from _subjects where name ilike 'creative%' order by id limit 1);
  maths     bigint := (select id from _subjects where name ilike 'math%' order by id limit 1);
  french    bigint := (select id from _subjects where name ilike 'french%' order by id limit 1);
  hw_ids    jsonb := coalesce((select jsonb_agg(id order by id) from _subjects where name ilike any (array['math%','kinyarwanda%','english%','ssre%','set%','french%']) and is_active), '[]'::jsonb);
  srules    jsonb := '{}'::jsonb; trules jsonb := '[]'::jsonb; hortance bigint := (select id from _users where role = 'teacher' and name ilike '%hortance%' order by id limit 1);
begin
  if creative is not null then srules := srules || jsonb_build_object(creative::text, jsonb_build_object('placement', 'afternoon_only')); end if;
  if maths    is not null then srules := srules || jsonb_build_object(maths::text,    jsonb_build_object('placement', 'morning_pref')); end if;
  if hortance is not null and french is not null then
    trules := jsonb_build_array(jsonb_build_object('teacher_id', hortance, 'subject_id', french, 'from', '14:20', 'until', null));
  end if;
  return jsonb_build_object(
    'days', jsonb_build_array(1,2,3,4,5),
    'periods', jsonb_build_array(
      jsonb_build_object('id','p1','label','Period 1','time','08:20-09:00','kind','period'),
      jsonb_build_object('id','p2','label','Period 2','time','09:00-09:40','kind','period'),
      jsonb_build_object('id','p3','label','Period 3','time','09:40-10:20','kind','period'),
      jsonb_build_object('id','brk','label','Break','time','10:20-10:40','kind','break'),
      jsonb_build_object('id','p4','label','Period 4','time','10:40-11:20','kind','period'),
      jsonb_build_object('id','p5','label','Period 5','time','11:20-12:00','kind','period'),
      jsonb_build_object('id','lun','label','Lunch','time','12:00-13:40','kind','break'),
      jsonb_build_object('id','p6','label','Period 6','time','13:40-14:20','kind','period'),
      jsonb_build_object('id','p7','label','Period 7','time','14:20-15:00','kind','period'),
      jsonb_build_object('id','p8','label','Period 8','time','15:00-15:40','kind','period'),
      jsonb_build_object('id','p9','label','Period 9','time','15:40-16:20','kind','period')),
    'day_skip', jsonb_build_object('5', jsonb_build_array('p9')),
    'blocks', jsonb_build_array(jsonb_build_array('p1','p2','p3'), jsonb_build_array('p4','p5'), jsonb_build_array('p6','p7','p8','p9')),
    'afternoon_from', '13:40',
    'daily_max', 3,
    'lower_class_ids', lower_ids,
    'consecutive', jsonb_build_object('lower', jsonb_build_object('subject', 2, 'teacher', 2), 'upper', jsonb_build_object('subject', 3, 'teacher', 4)),
    'subject_rules', srules,
    'teacher_rules', trules,
    'homework', jsonb_build_object('enabled', true, 'time', '16:20-16:40', 'slots', jsonb_build_object('default', 1, '5', 2),
        'subject_ids', hw_ids, 'once_per_week', true, 'next_day_lesson', true));
end $$;
revoke all on function _tt_default_config() from public, anon, authenticated;

create or replace function _tt_b_check(p_edit boolean) returns void
language plpgsql stable security definer set search_path = public, extensions as $$
begin
  if p_edit then
    if _role() <> 'super_admin' then raise exception 'NOT_ALLOWED: only the super administrator changes the timetable'; end if;
  elsif _role() not in ('super_admin', 'admin') then raise exception 'NOT_ALLOWED: the timetable builder is for administrators';
  end if;
end $$;
revoke all on function _tt_b_check(boolean) from public, anon, authenticated;

-- Everything the builder page needs in one call.
create or replace function _tt_builder_load(p_year bigint default null) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare y bigint := _p_year(p_year); cfg jsonb; saved boolean;
begin
  perform _tt_b_check(false);
  select config into cfg from _tt_rules where year_id = y; saved := cfg is not null;
  if cfg is null then cfg := _tt_default_config(); end if;
  return jsonb_build_object(
    'year', jsonb_build_object('id', y, 'name', (select name from _years where id = y), 'locked', coalesce((select is_locked from _years where id = y), false)),
    'years', (select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'active', t.is_active) order by t.start_date desc) from _years t),
    'can_edit', _role() = 'super_admin', 'rules_saved', saved, 'config', cfg,
    'classes', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', _p_class_name(c.id, y), 'level', c.level) order by c.sort_order, c.id)
                         from _class_years cy join _classes c on c.id = cy.class_id where cy.year_id = y), '[]'::jsonb),
    'subjects', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'level', s.level) order by s.name) from _subjects s where s.is_active), '[]'::jsonb),
    'teachers', coalesce((select jsonb_agg(jsonb_build_object('id', u.id, 'name', u.name) order by u.name) from _users u where u.role = 'teacher' and u.is_active), '[]'::jsonb),
    'assignments', coalesce((select jsonb_agg(jsonb_build_object('class_id', t.class_id, 'subject_id', t.subject_id, 'teacher_id', t.teacher_id) order by t.class_id, t.subject_id, t.teacher_id)
                         from _teaching t where t.year_id = y), '[]'::jsonb),
    'quotas', coalesce((select jsonb_agg(jsonb_build_object('class_id', q.class_id, 'subject_id', q.subject_id, 'periods', q.periods)) from _tt_quota q where q.year_id = y), '[]'::jsonb),
    'cells', coalesce((select jsonb_agg(jsonb_build_object('class_id', t.class_id, 'day', t.day, 'slot', t.slot, 'subject_id', t.subject_id, 'teacher_id', t.teacher_id, 'room', t.room)) from _timetable t where t.year_id = y), '[]'::jsonb),
    'homework', coalesce((select jsonb_agg(jsonb_build_object('class_id', h.class_id, 'day', h.day, 'idx', h.idx, 'subject_id', h.subject_id, 'teacher_id', h.teacher_id)) from _tt_homework h where h.year_id = y), '[]'::jsonb));
end $$;

create or replace function _tt_rules_save(p_year bigint, p_config jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public, extensions as $$
declare y bigint := _p_year(p_year); p jsonb;
begin
  perform _tt_b_check(true);
  if exists (select 1 from _years where id = y and is_locked) then raise exception 'LOCKED: this year is closed'; end if;
  if p_config is null or jsonb_typeof(p_config) <> 'object' then raise exception 'BAD_INPUT: the rules are empty'; end if;
  if jsonb_typeof(p_config->'periods') <> 'array' or jsonb_array_length(p_config->'periods') = 0 then raise exception 'BAD_INPUT: add at least one period'; end if;
  for p in select * from jsonb_array_elements(p_config->'periods') loop
    if coalesce(p->>'id', '') = '' then raise exception 'BAD_INPUT: every period needs a short name'; end if;
    if coalesce(p->>'time', '') !~ '^[0-2][0-9]:[0-5][0-9]-[0-2][0-9]:[0-5][0-9]$' then raise exception 'BAD_INPUT: write the time of % as 08:20-09:00', p->>'id'; end if;
    if (_tt_mins(p->>'time'))[1] >= (_tt_mins(p->>'time'))[2] then raise exception 'BAD_INPUT: % must end after it starts', p->>'id'; end if;
  end loop;
  if (select count(*) from jsonb_array_elements(p_config->'periods') e) <> (select count(distinct e->>'id') from jsonb_array_elements(p_config->'periods') e) then
    raise exception 'BAD_INPUT: two periods have the same short name'; end if;
  if jsonb_typeof(p_config->'days') <> 'array' or jsonb_array_length(p_config->'days') = 0 then raise exception 'BAD_INPUT: choose the school days'; end if;
  insert into _tt_rules (year_id, config, updated_by) values (y, p_config, _caller_id())
    on conflict (year_id) do update set config = excluded.config, updated_at = now(), updated_by = excluded.updated_by;
  insert into _audit_log (user_id, role, action, entity, entity_id, detail) values (_caller_id(), _role(), 'update', 'timetable_rules', y::text, jsonb_build_object('year', (select name from _years where id = y)));
  return jsonb_build_object('ok', true);
end $$;

create or replace function _tt_rules_reset(p_year bigint) returns jsonb
language plpgsql volatile security definer set search_path = public, extensions as $$
declare y bigint := _p_year(p_year);
begin
  perform _tt_b_check(true);
  if exists (select 1 from _years where id = y and is_locked) then raise exception 'LOCKED: this year is closed'; end if;
  delete from _tt_rules where year_id = y;
  insert into _audit_log (user_id, role, action, entity, entity_id, detail) values (_caller_id(), _role(), 'delete', 'timetable_rules', y::text, '{}'::jsonb);
  return jsonb_build_object('ok', true);
end $$;

-- Lessons per week. p_rows = [{class_id, subject_id, periods}]; 0 removes the line.
create or replace function _tt_quota_save(p_year bigint, p_rows jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public, extensions as $$
declare y bigint := _p_year(p_year); r jsonb; n int := 0;
begin
  perform _tt_b_check(true);
  if exists (select 1 from _years where id = y and is_locked) then raise exception 'LOCKED: this year is closed'; end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then raise exception 'BAD_INPUT: nothing to save'; end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    if (r->>'periods') is null or (r->>'periods') !~ '^[0-9]+$' or (r->>'periods')::int > 20 then raise exception 'BAD_INPUT: lessons per week must be a whole number from 0 to 20'; end if;
    if not exists (select 1 from _class_years where class_id = (r->>'class_id')::bigint and year_id = y) then raise exception 'NOT_FOUND: that class does not run in this year'; end if;
    if (r->>'periods')::int = 0 then delete from _tt_quota where year_id = y and class_id = (r->>'class_id')::bigint and subject_id = (r->>'subject_id')::bigint;
    else
      insert into _tt_quota (year_id, class_id, subject_id, periods) values (y, (r->>'class_id')::bigint, (r->>'subject_id')::bigint, (r->>'periods')::int)
        on conflict (year_id, class_id, subject_id) do update set periods = excluded.periods, updated_at = now();
    end if;
    n := n + 1;
  end loop;
  insert into _audit_log (user_id, role, action, entity, entity_id, detail) values (_caller_id(), _role(), 'update', 'timetable_quota', y::text, jsonb_build_object('lines', n));
  return jsonb_build_object('ok', true, 'saved', n);
end $$;

create or replace function _tt_quota_copy(p_from bigint, p_to bigint) returns jsonb
language plpgsql volatile security definer set search_path = public, extensions as $$
declare n int;
begin
  perform _tt_b_check(true);
  if p_from is null or p_to is null or p_from = p_to then raise exception 'BAD_INPUT: choose two different years'; end if;
  if exists (select 1 from _years where id = p_to and is_locked) then raise exception 'LOCKED: this year is closed'; end if;
  insert into _tt_quota (year_id, class_id, subject_id, periods)
    select p_to, q.class_id, q.subject_id, q.periods from _tt_quota q where q.year_id = p_from
      and exists (select 1 from _class_years cy where cy.year_id = p_to and cy.class_id = q.class_id)
    on conflict (year_id, class_id, subject_id) do nothing;
  get diagnostics n = row_count;
  return jsonb_build_object('ok', true, 'copied', n);
end $$;

-- The school's usual weekly lessons (from the standalone timetable file), matched by class and subject name. Existing lines are never overwritten.
create or replace function _tt_quota_seed(p_year bigint) returns jsonb
language plpgsql volatile security definer set search_path = public, extensions as $$
declare y bigint := _p_year(p_year); n int := 0; skipped int := 0; r record; cid bigint; sid bigint;
begin
  perform _tt_b_check(true);
  if exists (select 1 from _years where id = y and is_locked) then raise exception 'LOCKED: this year is closed'; end if;
  for r in select * from (values
    ('PRIMARY 1A','Kinyarwanda',7),('PRIMARY 1B','Kinyarwanda',7),('PRIMARY 2','Kinyarwanda',7),('PRIMARY 3','Kinyarwanda',7),('PRIMARY 4','Kinyarwanda',7),('PRIMARY 5','Kinyarwanda',7),('PRIMARY 6','Kinyarwanda',8),
    ('PRIMARY 1A','English',5),('PRIMARY 1B','English',5),('PRIMARY 2','English',5),('PRIMARY 3','English',5),('PRIMARY 4','English',5),('PRIMARY 5','English',5),('PRIMARY 6','English',8),
    ('PRIMARY 1A','Mathematics',8),('PRIMARY 1B','Mathematics',8),('PRIMARY 2','Mathematics',8),('PRIMARY 3','Mathematics',8),('PRIMARY 4','Mathematics',7),('PRIMARY 5','Mathematics',7),('PRIMARY 6','Mathematics',8),
    ('PRIMARY 1A','SET',5),('PRIMARY 1B','SET',5),('PRIMARY 2','SET',5),('PRIMARY 3','SET',5),('PRIMARY 4','SET',7),('PRIMARY 5','SET',7),('PRIMARY 6','SET',9),
    ('PRIMARY 1A','SSRE',5),('PRIMARY 1B','SSRE',5),('PRIMARY 2','SSRE',5),('PRIMARY 3','SSRE',5),('PRIMARY 4','SSRE',7),('PRIMARY 5','SSRE',7),('PRIMARY 6','SSRE',8),
    ('PRIMARY 1A','Reading',6),('PRIMARY 1B','Reading',6),('PRIMARY 2','Reading',6),('PRIMARY 3','Reading',6),('PRIMARY 4','Reading',3),('PRIMARY 5','Reading',3),('PRIMARY 6','Reading',1),
    ('PRIMARY 1A','Creative Arts',1),('PRIMARY 1B','Creative Arts',1),('PRIMARY 2','Creative Arts',1),('PRIMARY 3','Creative Arts',1),('PRIMARY 4','Creative Arts',1),('PRIMARY 5','Creative Arts',1),
    ('PRIMARY 1A','French',7),('PRIMARY 1B','French',7),('PRIMARY 2','French',7),('PRIMARY 3','French',7),('PRIMARY 4','French',7),('PRIMARY 5','French',7),('PRIMARY 6','French',2)
  ) v(cname, sname, per) loop
    select c.id into cid from _classes c join _class_years cy on cy.class_id = c.id and cy.year_id = y where upper(c.name) = r.cname limit 1;
    select s.id into sid from _subjects s where s.is_active and lower(s.name) = lower(r.sname) limit 1;
    if cid is null or sid is null then skipped := skipped + 1; continue; end if;
    insert into _tt_quota (year_id, class_id, subject_id, periods) values (y, cid, sid, r.per) on conflict (year_id, class_id, subject_id) do nothing;
    if found then n := n + 1; end if;
  end loop;
  return jsonb_build_object('ok', true, 'added', n, 'skipped', skipped);
end $$;

-- Save one class: every lesson cell and the homework row, in one go. A teacher in two places at once is refused.
create or replace function _tt_bulk_save(p_year bigint, p_class bigint, p_cells jsonb, p_homework jsonb default '[]'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public, extensions as $$
declare y bigint := _p_year(p_year); c jsonb; why text; ins int := 0; upd int := 0; del int := 0; k int; seen text[] := '{}'; key text;
begin
  perform _tt_b_check(true);
  if exists (select 1 from _years where id = y and is_locked) then raise exception 'LOCKED: this year is closed'; end if;
  if not exists (select 1 from _class_years where class_id = p_class and year_id = y) then raise exception 'NOT_FOUND: this class does not run in this year'; end if;
  if p_cells is null or jsonb_typeof(p_cells) <> 'array' then raise exception 'BAD_INPUT: nothing to save'; end if;
  for c in select * from jsonb_array_elements(p_cells) loop
    if coalesce(c->>'slot', '') !~ '^[0-2][0-9]:[0-5][0-9]-[0-2][0-9]:[0-5][0-9]$' then raise exception 'BAD_INPUT: a period time is not written as 08:20-09:00'; end if;
    if (c->>'day') is null or (c->>'day')::int not between 1 and 6 then raise exception 'BAD_INPUT: choose a day'; end if;
    if (c->>'subject_id') is null then raise exception 'BAD_INPUT: a lesson has no subject'; end if;
    key := (c->>'day') || '|' || (c->>'slot');
    if key = any (seen) then raise exception 'BAD_INPUT: two lessons share the same period (%)', key; end if;
    seen := array_append(seen, key);
    if (c->>'teacher_id') is not null and not exists (select 1 from _users where id = (c->>'teacher_id')::bigint and role = 'teacher' and is_active) then raise exception 'BAD_INPUT: choose an active teacher'; end if;
    why := _tt_clash(y, p_class, (c->>'day')::int, c->>'slot', nullif(c->>'teacher_id', '')::bigint, null, null);
    if why is not null then raise exception 'CLASH: %', why; end if;
  end loop;
  -- remove the lessons that are no longer in the list
  delete from _timetable t where t.year_id = y and t.class_id = p_class
    and not exists (select 1 from jsonb_array_elements(p_cells) e where (e->>'day')::int = t.day and e->>'slot' = t.slot);
  get diagnostics del = row_count;
  for c in select * from jsonb_array_elements(p_cells) loop
    insert into _timetable (year_id, class_id, day, slot, subject_id, teacher_id)
      values (y, p_class, (c->>'day')::int, c->>'slot', (c->>'subject_id')::bigint, nullif(c->>'teacher_id', '')::bigint)
    on conflict (year_id, class_id, day, slot) do update set subject_id = excluded.subject_id, teacher_id = excluded.teacher_id
      where (_timetable.subject_id, _timetable.teacher_id) is distinct from (excluded.subject_id, excluded.teacher_id);
    get diagnostics k = row_count; if k > 0 then ins := ins + 1; end if;
  end loop;
  -- the homework row of this class
  delete from _tt_homework where year_id = y and class_id = p_class;
  if p_homework is not null and jsonb_typeof(p_homework) = 'array' then
    for c in select * from jsonb_array_elements(p_homework) loop
      insert into _tt_homework (year_id, class_id, day, idx, subject_id, teacher_id)
        values (y, p_class, (c->>'day')::int, (c->>'idx')::int, (c->>'subject_id')::bigint, nullif(c->>'teacher_id', '')::bigint);
    end loop;
  end if;
  insert into _audit_log (user_id, role, action, entity, entity_id, detail)
    values (_caller_id(), _role(), 'update', 'timetable_class', p_class::text, jsonb_build_object('class', _p_class_name(p_class, y), 'lessons', jsonb_array_length(p_cells), 'changed', ins, 'removed', del));
  return jsonb_build_object('ok', true, 'lessons', jsonb_array_length(p_cells), 'changed', ins, 'removed', del);
end $$;

do $$ declare f text; begin
  foreach f in array array['_tt_builder_load(bigint)', '_tt_rules_save(bigint,jsonb)', '_tt_rules_reset(bigint)', '_tt_quota_save(bigint,jsonb)', '_tt_quota_copy(bigint,bigint)', '_tt_quota_seed(bigint)', '_tt_bulk_save(bigint,bigint,jsonb,jsonb)'] loop
    execute format('revoke all on function %s from public', f);
    execute format('grant execute on function %s to anon, authenticated', f);
  end loop;
end $$;

commit;
notify pgrst, 'reload schema';
select 'ok: 040_timetable_builder' as result;
