-- 035  Carry a learner's unpaid balance forward to a later year (and term). The old fee lines are closed as
-- "carried forward" (shown as a waiver with that reason) and one "Balance brought forward" line is created in the new year.
-- Super administrator only. It can be undone while nothing has been paid on the new line. Run after 026 to 029.
begin;

insert into _fee_types (name, kind, frequency, is_mandatory, is_retired, sort_order)
values ('Balance brought forward', 'carry_over', 'once', false, false, 900) on conflict (name) do nothing;

create table if not exists _carryovers (
  id           bigint generated always as identity primary key,
  student_id   bigint not null references _students(id),
  from_year_id bigint not null references _years(id),
  to_year_id   bigint not null references _years(id),
  to_term_id   bigint references _terms(id),
  amount       numeric(12, 0) not null check (amount > 0),
  new_fee_id   bigint references _fees(id),
  created_by   bigint,
  created_at   timestamptz not null default now(),
  undone       boolean not null default false,
  undone_at    timestamptz
);
create table if not exists _carryover_items (
  carryover_id bigint not null references _carryovers(id) on delete cascade,
  fee_id       bigint not null references _fees(id),
  amount       numeric(12, 0) not null,
  primary key (carryover_id, fee_id)
);
do $$ declare t text; begin
  foreach t in array array['_carryovers', '_carryover_items'] loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from anon, authenticated', t);
    execute format('drop trigger if exists %I on %I', t || '_audit', t);
    execute format('create trigger %I after insert or update or delete on %I for each row execute function _audit_trigger()', t || '_audit', t);
  end loop;
end $$;
revoke all on sequence _carryovers_id_seq from anon, authenticated;

create or replace function _carry_preview(p_from bigint, p_to bigint default null) returns jsonb
language plpgsql volatile security definer set search_path = public, extensions as $$
declare v_start date; v_out jsonb;
begin
  perform _fin_check();
  select start_date into v_start from _years where id = p_from;
  if v_start is null then raise exception 'NOT_FOUND: choose the year to carry from'; end if;
  select jsonb_build_object(
    'years', coalesce((select jsonb_agg(jsonb_build_object('id', y.id, 'name', y.name, 'locked', y.is_locked) order by y.start_date) from _years y where y.start_date > v_start), '[]'::jsonb),
    'terms', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name) order by t.term_number) from _terms t where t.year_id = p_to), '[]'::jsonb),
    'rows', coalesce((select jsonb_agg(x order by x.name) from (
        select s.id as student_id, s.student_code as code, s.last_name || ' ' || s.first_name as name, s.status, _p_class_name(e.class_id, p_from) as class_name,
               sum(greatest(_fee_net_due(f.id), 0)) as balance,
               (p_to is not null and exists (select 1 from _enrollments e2 where e2.student_id = s.id and e2.year_id = p_to)) as enrolled_next
          from _fees f join _students s on s.id = f.student_id left join _enrollments e on e.student_id = s.id and e.year_id = p_from
         where f.year_id = p_from and f.status = 'active' and s.deleted_at is null
         group by s.id, s.student_code, s.last_name, s.first_name, s.status, e.class_id
        having sum(greatest(_fee_net_due(f.id), 0)) > 0) x), '[]'::jsonb),
    'done', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', s.last_name || ' ' || s.first_name, 'amount', c.amount, 'to_year', (select name from _years where id = c.to_year_id), 'at', c.created_at,
                  'can_undo', not c.undone and not exists (select 1 from _payment_allocations pa join _payments p on p.id = pa.payment_id and p.status = 'valid' where pa.fee_id = c.new_fee_id), 'undone', c.undone) order by c.id desc)
                 from _carryovers c join _students s on s.id = c.student_id where c.from_year_id = p_from), '[]'::jsonb),
    'can_edit', _role() = 'super_admin') into v_out;
  return v_out;
end $$;

create or replace function _carry_apply(p_from bigint, p_to bigint, p_term bigint, p_students jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public, extensions as $$
declare v_fs date; v_ts date; v_lock text; v_type bigint; v_term bigint := p_term; v_due date; sid bigint; v_tot numeric; v_new bigint; v_cid bigint; f record;
        v_n int := 0; v_sum numeric := 0; v_skip int := 0; v_fn text; v_tn text;
begin
  perform _fin_check(true);
  select start_date, name into v_fs, v_fn from _years where id = p_from; select start_date, name into v_ts, v_tn from _years where id = p_to;
  if v_fs is null or v_ts is null or v_ts <= v_fs then raise exception 'BAD_INPUT: carry into a year that comes after %', v_fn; end if;
  if exists (select 1 from _years where id = p_to and is_locked) then raise exception 'LOCKED: % is closed', v_tn; end if;
  if jsonb_typeof(p_students) <> 'array' or jsonb_array_length(p_students) = 0 then raise exception 'BAD_INPUT: choose at least one learner'; end if;
  if v_term is not null and not exists (select 1 from _terms where id = v_term and year_id = p_to) then raise exception 'BAD_INPUT: that term is not in %', v_tn; end if;
  if v_term is null then select id into v_term from _terms where year_id = p_to order by term_number limit 1; end if;
  select coalesce((select start_date from _terms where id = v_term), v_ts) into v_due;
  select id into v_type from _fee_types where name = 'Balance brought forward';
  perform set_config('elf.apply_edit', 'on', true);
  for sid in select (jsonb_array_elements_text(p_students))::bigint loop
    if not exists (select 1 from _enrollments e where e.student_id = sid and e.year_id = p_to) then v_skip := v_skip + 1; continue; end if;
    select coalesce(sum(greatest(_fee_net_due(f2.id), 0)), 0) into v_tot from _fees f2 where f2.student_id = sid and f2.year_id = p_from and f2.status = 'active';
    if v_tot <= 0 then v_skip := v_skip + 1; continue; end if;
    insert into _fees (student_id, year_id, term_id, fee_type_id, amount, due_date, notes, created_by)
      values (sid, p_to, v_term, v_type, v_tot, v_due, 'Balance brought forward from ' || v_fn, _caller_id()) returning id into v_new;
    insert into _carryovers (student_id, from_year_id, to_year_id, to_term_id, amount, new_fee_id, created_by) values (sid, p_from, p_to, v_term, v_tot, v_new, _caller_id()) returning id into v_cid;
    for f in select id, _fee_net_due(id) as due from _fees where student_id = sid and year_id = p_from and status = 'active' and _fee_net_due(id) > 0 loop
      update _fees set waived_amount = waived_amount + f.due, waiver_reason = case when coalesce(waiver_reason, '') = '' then 'Carried forward to ' || v_tn else waiver_reason || '; carried forward to ' || v_tn end where id = f.id;
      insert into _carryover_items (carryover_id, fee_id, amount) values (v_cid, f.id, f.due);
    end loop;
    v_n := v_n + 1; v_sum := v_sum + v_tot;
  end loop;
  return jsonb_build_object('ok', true, 'learners', v_n, 'amount', v_sum, 'skipped', v_skip);
end $$;

create or replace function _carry_undo(p_id bigint) returns jsonb
language plpgsql volatile security definer set search_path = public, extensions as $$
declare c _carryovers; it record; v_tn text;
begin
  perform _fin_check(true);
  select * into c from _carryovers where id = p_id;
  if c.id is null then raise exception 'NOT_FOUND: carry-over not found'; end if;
  if c.undone then raise exception 'LOCKED: this carry-over was already undone'; end if;
  if exists (select 1 from _payment_allocations pa join _payments p on p.id = pa.payment_id and p.status = 'valid' where pa.fee_id = c.new_fee_id) then
    raise exception 'BLOCKED: money has already been paid on the carried balance. Reverse that payment first.'; end if;
  select name into v_tn from _years where id = c.to_year_id;
  perform set_config('elf.apply_edit', 'on', true);
  for it in select * from _carryover_items where carryover_id = p_id loop
    update _fees set waived_amount = greatest(waived_amount - it.amount, 0),
           waiver_reason = nullif(btrim(regexp_replace(coalesce(waiver_reason, ''), ';? ?[Cc]arried forward to ' || v_tn, '', 'g')), '') where id = it.fee_id;
  end loop;
  update _fees set status = 'cancelled', cancel_reason = 'Carry-over undone' where id = c.new_fee_id;
  update _carryovers set undone = true, undone_at = now() where id = p_id;
  return jsonb_build_object('ok', true);
end $$;

grant execute on function _carry_preview(bigint, bigint), _carry_apply(bigint, bigint, bigint, jsonb), _carry_undo(bigint) to anon, authenticated;
commit;
notify pgrst, 'reload schema';
select 'ok: 035_carryover' as result;
