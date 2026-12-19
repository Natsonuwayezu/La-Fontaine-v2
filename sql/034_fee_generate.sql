-- 034  Create the fee lines of a year from the price grid (for learners enrolled in that year), without ever duplicating a line.
-- Termly fees get one line per term, yearly fees one line, "once" fees only if the learner never had that fee before.
-- Only mandatory, non-retired fee types are created. Run after 026. Safe to run twice.
begin;

create or replace function _fee_candidates(p_year bigint)
returns table (student_id bigint, class_id bigint, fee_type_id bigint, term_id bigint, amount numeric, due_date date)
language sql stable security definer set search_path = public, extensions as $$
  with base as (
    select e.student_id, e.class_id, ft.id as fee_type_id, ft.frequency, pr.amount
      from _enrollments e
      join _students s on s.id = e.student_id and s.status = 'Active' and s.deleted_at is null
      join _fee_prices pr on pr.class_id = e.class_id and pr.year_id = e.year_id
      join _fee_types ft on ft.id = pr.fee_type_id and ft.is_mandatory and not ft.is_retired
     where e.year_id = p_year and e.status = 'active'),
  tm as (select id, start_date, term_number from _terms where year_id = p_year),
  first_t as (select id, start_date from tm order by term_number limit 1),
  cand as (
    select b.student_id, b.class_id, b.fee_type_id, t.id as term_id, b.amount, t.start_date as due_date from base b cross join tm t where b.frequency = 'termly'
    union all
    select b.student_id, b.class_id, b.fee_type_id, f.id, b.amount, f.start_date from base b cross join first_t f where b.frequency in ('yearly', 'once'))
  select c.* from cand c
   where not exists (select 1 from _fees f where f.student_id = c.student_id and f.fee_type_id = c.fee_type_id and f.status = 'active'
                       and (case when (select frequency from _fee_types where id = c.fee_type_id) = 'once' then true
                                 else f.year_id = p_year and f.term_id is not distinct from c.term_id end))
$$;
revoke all on function _fee_candidates(bigint) from public, anon, authenticated;

-- p_apply = false only counts (a preview); true creates the lines. Super administrator only.
create or replace function _fees_generate(p_year bigint default null, p_apply boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = public, extensions as $$
declare y bigint := _p_year(p_year); v_lock text; v_n int := 0; v_out jsonb;
begin
  if _role() <> 'super_admin' then raise exception 'NOT_ALLOWED: only the super administrator creates fee lines'; end if;
  if exists (select 1 from _years where id = y and is_locked) then raise exception 'LOCKED: this year is closed'; end if;
  perform set_config('elf.apply_edit', 'on', true);
  if p_apply then
    insert into _fees (student_id, year_id, term_id, fee_type_id, amount, due_date, created_by)
    select c.student_id, y, c.term_id, c.fee_type_id, c.amount, c.due_date, _caller_id() from _fee_candidates(y) c;
    get diagnostics v_n = row_count;
  end if;
  select jsonb_build_object('year', (select name from _years where id = y), 'applied', p_apply, 'created', v_n,
    'lines', (select count(*) from _fee_candidates(y)), 'learners', (select count(distinct student_id) from _fee_candidates(y)),
    'amount', coalesce((select sum(amount) from _fee_candidates(y)), 0),
    'by_type', coalesce((select jsonb_agg(jsonb_build_object('name', ft.name, 'lines', x.n, 'amount', x.a) order by ft.sort_order, ft.id)
                           from (select fee_type_id, count(*) as n, sum(amount) as a from _fee_candidates(y) group by 1) x join _fee_types ft on ft.id = x.fee_type_id), '[]'::jsonb),
    'missing_prices', coalesce((select jsonb_agg(jsonb_build_object('class', _p_class_name(m.class_id, y), 'fee', m.fee, 'learners', m.n) order by m.class_id)
                           from (select e.class_id, ft.name as fee, count(*) as n from _enrollments e join _students s on s.id = e.student_id and s.status = 'Active' and s.deleted_at is null
                                   cross join _fee_types ft where e.year_id = y and e.status = 'active' and ft.is_mandatory and not ft.is_retired
                                    and not exists (select 1 from _fee_prices p where p.year_id = y and p.class_id = e.class_id and p.fee_type_id = ft.id)
                                  group by 1, 2) m), '[]'::jsonb)) into v_out;
  return v_out;
end $$;
grant execute on function _fees_generate(bigint, boolean) to anon, authenticated;

commit;
notify pgrst, 'reload schema';
select 'ok: 034_fee_generate' as result;
