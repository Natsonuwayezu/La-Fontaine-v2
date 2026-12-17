-- 027_finance_migrate.sql
-- Stage 9: copy the old fees and receipts into the new finance tables. TEST database only. Run after 026_finance.sql.
-- It READS the old tables and never changes them. Safe to run twice: rows already copied are skipped.
-- One transaction: if anything fails, nothing is copied. READ THE REPORT AT THE END before you trust the copy.
--
-- How "paid" is carried over:
--   * every fee line keeps exactly the paid amount it has in the old system
--   * receipts are matched to those lines in order (oldest due date first, receipts oldest first)
--   * where the old fee lines say MORE was paid than the receipts add up to (2025-2026: 74 learners, 1,685,000 RWF),
--     the difference is added as one clearly named entry, receipt number OLD-<year>-<learner code>, kind "carried over".
--     These entries are the accountant's review list; they are not real receipts.
begin;
select set_config('elf.apply_edit', 'on', true);
do $$ declare t text; begin
  foreach t in array array['_fee_types', '_fee_prices', '_fees', '_payments', '_payment_reversals', '_fee_requests'] loop
    execute format('alter table %I disable trigger %I', t, t || '_audit');
  end loop;
end $$;

-- 1. fee types (the old duplicates stay as retired types, so last year's figures stay exactly as they were)
insert into _fee_types (old_id, name, kind, frequency, is_mandatory, is_retired, sort_order)
select c.id, btrim(c.name), c.fee_type,
       case lower(coalesce(c.reset_frequency, '')) when 'annual' then 'yearly' when 'yearly' then 'yearly' when 'one_time' then 'once' when 'once' then 'once' else 'termly' end,
       coalesce(c.is_mandatory, true), (not coalesce(c.is_active, true)) or c.deleted_at is not null, coalesce(c.sort_order, 100)
  from fee_categories c
on conflict do nothing;

-- 2. prices
insert into _fee_prices (old_id, fee_type_id, class_id, year_id, amount)
select distinct on (t.id, fa.class_id, fa.academic_year_id) fa.id, t.id, fa.class_id, fa.academic_year_id, round(fa.amount)
  from fee_amounts fa
  join _fee_types t on t.old_id = fa.fee_category_id
  join _classes c on c.id = fa.class_id
  join _years y on y.id = fa.academic_year_id
 where fa.amount is not null and fa.amount >= 0
 order by t.id, fa.class_id, fa.academic_year_id, fa.id desc
on conflict do nothing;

-- 3. fee lines (a line the old system deleted or archived is kept as "cancelled"; a fully waived line keeps its full waiver)
insert into _fees (old_id, student_id, year_id, term_id, fee_type_id, amount, waived_amount, waiver_reason, due_date, status, cancel_reason, needs_review, notes, created_at)
select sf.id, ns.id, y.id, tt.id, t.id, round(sf.amount),
       least(round(sf.amount), greatest(0, round(case when coalesce(sf.is_waived, false) then sf.amount else coalesce(sf.waived_amount, 0) end))),
       nullif(btrim(coalesce(sf.waiver_reason, '')), ''), sf.due_date,
       case when coalesce(sf.manually_deleted, false) or coalesce(sf.is_archived, false) then 'cancelled' else 'active' end,
       case when coalesce(sf.manually_deleted, false) then 'Deleted in the old system' when coalesce(sf.is_archived, false) then 'Archived in the old system' end,
       sf.is_approved is false, nullif(btrim(coalesce(sf.notes, '')), ''), coalesce(sf.created_at, now())
  from student_fees sf
  join _students ns on ns.old_id = sf.student_id
  join _years y on y.id = sf.academic_year_id
  join _fee_types t on t.old_id = sf.fee_category_id
  left join _terms tt on tt.id = sf.term_id and tt.year_id = y.id
 where sf.amount is not null and sf.amount >= 0
on conflict do nothing;

-- 4. receipts
insert into _payments (old_id, receipt_no, student_id, year_id, amount, kind, method, reference, paid_on, received_by, recorded_by, status, notes, created_at)
select p.id, btrim(p.receipt_number), ns.id,
       coalesce(p.academic_year_id, (select y.id from _years y where coalesce(p.payment_date, p.created_at::date) between y.start_date and y.end_date order by y.id desc limit 1)),
       round(p.amount), 'receipt',
       case when lower(coalesce(p.payment_method, '')) like '%mobile%' or lower(coalesce(p.payment_method, '')) like '%momo%' then 'mobile_money'
            when lower(coalesce(p.payment_method, '')) like '%bank%' then 'bank_transfer' else 'cash' end,
       nullif(btrim(coalesce(p.reference_number, p.reference, '')), ''), coalesce(p.payment_date, p.created_at::date), nullif(btrim(coalesce(p.received_by_name, '')), ''),
       (select u.id from _users u where u.id = p.recorded_by), 'valid', nullif(btrim(coalesce(p.notes, '')), ''), coalesce(p.created_at, now())
  from payments p
  join _students ns on ns.old_id = p.student_id
 where p.amount is not null and round(p.amount) > 0 and coalesce(p.academic_year_id, (select y.id from _years y where coalesce(p.payment_date, p.created_at::date) between y.start_date and y.end_date order by y.id desc limit 1)) is not null
on conflict do nothing;

-- 5. carried-over entries: where the old fee lines say more was paid than the receipts add up to
insert into _payments (receipt_no, student_id, year_id, amount, kind, method, paid_on, status, notes)
select 'OLD-' || y.name || '-' || s.student_code, c.student_id, c.year_id, c.cap - coalesce(r.paid, 0), 'carried_over', null, coalesce(y.end_date, current_date), 'valid',
       'Carried over from the old system: its fee lines showed more paid than its receipts add up to. Please review.'
  from (select f.student_id, f.year_id, sum(round(coalesce(sf.paid_amount, 0))) cap from _fees f join student_fees sf on sf.id = f.old_id where f.status = 'active' group by 1, 2) c
  left join (select student_id, year_id, sum(amount) paid from _payments where kind = 'receipt' and status = 'valid' group by 1, 2) r on r.student_id = c.student_id and r.year_id = c.year_id
  join _students s on s.id = c.student_id
  join _years y on y.id = c.year_id
 where c.cap - coalesce(r.paid, 0) > 0
on conflict (receipt_no) do nothing;

-- 6. which fee each receipt paid: each fee line is filled to its old "paid" figure, oldest due date first, receipts oldest first (the carried-over entry last)
with lines as (
  select f.id fee_id, f.student_id, f.year_id, round(coalesce(sf.paid_amount, 0)) cap,
         sum(round(coalesce(sf.paid_amount, 0))) over (partition by f.student_id, f.year_id order by f.due_date nulls last, f.id) le
    from _fees f join student_fees sf on sf.id = f.old_id where f.status = 'active'),
l as (select fee_id, student_id, year_id, le - cap ls, le from lines where cap > 0),
pays as (select id payment_id, student_id, year_id, amount, sum(amount) over (partition by student_id, year_id order by (kind = 'carried_over'), paid_on, id) pe from _payments where status = 'valid'),
p as (select payment_id, student_id, year_id, pe - amount ps, pe from pays)
insert into _payment_allocations (payment_id, fee_id, amount)
select p.payment_id, l.fee_id, least(p.pe, l.le) - greatest(p.ps, l.ls)
  from p join l on l.student_id = p.student_id and l.year_id = p.year_id and least(p.pe, l.le) > greatest(p.ps, l.ls)
on conflict (payment_id, fee_id) do nothing;

-- 7. requests that were waiting for approval come over as open waiver requests
insert into _fee_requests (old_id, kind, student_id, fee_id, amount, reason, status, created_at)
select r.id, 'waiver', ns.id,
       (select f.id from _fees f join _fee_types t on t.id = f.fee_type_id where f.student_id = ns.id and t.old_id = r.fee_category_id and f.status = 'active' order by f.year_id desc limit 1),
       round(r.amount), coalesce(nullif(btrim(coalesce(r.reason, '')), ''), '(no reason given in the old system)'),
       case lower(coalesce(r.status, 'pending')) when 'approved' then 'approved' when 'rejected' then 'refused' when 'refused' then 'refused' else 'pending' end,
       coalesce(r.created_at, now())
  from fee_approval_requests r join _students ns on ns.old_id = r.student_id
on conflict do nothing;

do $$ declare t text; begin
  foreach t in array array['_fee_types', '_fee_prices', '_fees', '_payments', '_payment_reversals', '_fee_requests'] loop
    execute format('alter table %I enable trigger %I', t, t || '_audit');
  end loop;
end $$;
select set_config('elf.apply_edit', 'off', true);
commit;

-- ───────── report: check these numbers ─────────
select 'fee types   old / new' as check_name, (select count(*) from fee_categories)::text || ' / ' || (select count(*) from _fee_types where old_id is not null)::text as result
union all select 'prices      old / new', (select count(*) from fee_amounts)::text || ' / ' || (select count(*) from _fee_prices where old_id is not null)::text
union all select 'fee lines   old / new (of which cancelled)', (select count(*) from student_fees)::text || ' / ' || (select count(*) from _fees where old_id is not null)::text || ' (' || (select count(*) from _fees where status = 'cancelled')::text || ')'
union all select 'fee lines NOT copied (unknown learner, year or type)', (select count(*) from student_fees sf where not exists (select 1 from _fees f where f.old_id = sf.id))::text
union all select 'receipts    old / new', (select count(*) from payments)::text || ' / ' || (select count(*) from _payments where kind = 'receipt' and old_id is not null)::text
union all select 'receipts NOT copied (unknown learner, year, or amount not above 0)', (select count(*) from payments p where not exists (select 1 from _payments x where x.old_id = p.id))::text
union all select 'receipt money    old / new (francs)', coalesce((select sum(round(amount)) from payments)::text, '0') || ' / ' || coalesce((select sum(amount) from _payments where kind = 'receipt' and old_id is not null)::text, '0')
union all select 'carried-over entries (review list): count / francs', (select count(*) from _payments where kind = 'carried_over')::text || ' / ' || coalesce((select sum(amount) from _payments where kind = 'carried_over')::text, '0')
union all select 'paid on fee lines: old / new (must be equal)', coalesce((select sum(round(coalesce(sf.paid_amount, 0))) from student_fees sf join _fees f on f.old_id = sf.id where f.status = 'active')::text, '0') || ' / ' || coalesce((select sum(pa.amount) from _payment_allocations pa join _fees f on f.id = pa.fee_id where f.status = 'active')::text, '0')
union all select 'learners whose balance differs from the old system (must be 0)', (
    select count(*) from (select f.student_id, f.year_id, sum(f.amount - f.waived_amount) - sum(round(coalesce(sf.paid_amount, 0))) old_bal from _fees f join student_fees sf on sf.id = f.old_id where f.status = 'active' group by 1, 2) o
    left join (select student_id, year_id, sum(amount) paid from _payments where status = 'valid' group by 1, 2) n on n.student_id = o.student_id and n.year_id = o.year_id
    join (select student_id, year_id, sum(amount - waived_amount) due from _fees where status = 'active' group by 1, 2) d on d.student_id = o.student_id and d.year_id = o.year_id
   where abs((d.due - coalesce(n.paid, 0)) - o.old_bal) > 0.5)::text
union all select 'fee lines marked "not approved" (review list)', (select count(*) from _fees where needs_review)::text
union all select 'waiver requests brought over (pending)', (select count(*) from _fee_requests where old_id is not null and status = 'pending')::text || ' of ' || (select count(*) from fee_approval_requests)::text;
