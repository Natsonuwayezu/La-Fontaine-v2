-- 028  Payments: record a payment, share it across fees, receipts, list and print log.
-- Run after 026 and 027. Safe to run twice. Cash, Mobile Money and Bank Transfer; a reference is required for the last two.
-- Who: accountant, administrator and super administrator can record and print. Teachers cannot see any of it.
begin;

create table if not exists _receipt_prints (
  id         bigserial primary key,
  payment_id bigint not null references _payments(id),
  printed_by bigint references _users(id),
  printed_at timestamptz not null default now()
);
create index if not exists _receipt_prints_pay on _receipt_prints (payment_id);
alter table _receipt_prints enable row level security;
revoke all on _receipt_prints from anon, authenticated;

-- The fees of a learner that still need money, oldest first (due date, then term, then the order of the fee catalogue).
create or replace function _pay_open_fees(p_student bigint, p_year bigint)
returns table (fee_id bigint, fee_name text, term_name text, due_date date, amount numeric, waived numeric, paid numeric, outstanding numeric)
language sql stable security definer set search_path = public, extensions as $$
  select f.id, ft.name, t.name, f.due_date, f.amount, f.waived_amount, coalesce(a.paid, 0),
         f.amount - f.waived_amount - coalesce(a.paid, 0)
    from _fees f
    join _fee_types ft on ft.id = f.fee_type_id
    left join _terms t on t.id = f.term_id
    left join (select pa.fee_id, sum(pa.amount) paid from _payment_allocations pa join _payments p on p.id = pa.payment_id and p.status = 'valid' group by 1) a on a.fee_id = f.id
   where f.student_id = p_student and f.year_id = p_year and f.status = 'active'
   order by f.due_date nulls last, t.term_number nulls last, ft.sort_order, f.id
$$;

-- Money that is on the account but not yet attached to a fee (an advance, or a payment larger than what was due).
create or replace function _pay_sweep(p_student bigint, p_year bigint) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare pay record; fee record; room numeric; take numeric;
begin
  for pay in select p.id, p.amount - coalesce((select sum(amount) from _payment_allocations where payment_id = p.id), 0) rest
               from _payments p where p.student_id = p_student and p.year_id = p_year and p.status = 'valid' order by p.id loop
    room := pay.rest;
    if room <= 0 then continue; end if;
    for fee in select * from _pay_open_fees(p_student, p_year) where outstanding > 0 loop
      exit when room <= 0;
      take := least(room, fee.outstanding);
      insert into _payment_allocations (payment_id, fee_id, amount) values (pay.id, fee.fee_id, take)
        on conflict (payment_id, fee_id) do update set amount = _payment_allocations.amount + excluded.amount;
      room := room - take;
    end loop;
  end loop;
end $$;

-- Find a learner by name or code while recording a payment.
create or replace function _pay_find(p_q text) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare y bigint := _p_year(null); q text := nullif(btrim(coalesce(p_q, '')), '');
begin
  perform _fin_check();
  if q is null or length(q) < 2 then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(to_jsonb(z)) from (
    select s.id, s.student_code code, btrim(s.last_name || ' ' || s.first_name) name, _p_class_name(e.class_id, y) class_name,
           coalesce((select sum(f.amount - f.waived_amount) from _fees f where f.student_id = s.id and f.year_id = y and f.status = 'active'), 0)
         - coalesce((select sum(p.amount) from _payments p where p.student_id = s.id and p.year_id = y and p.status = 'valid'), 0) balance,
           (select gg.phone from _student_guardians sg join _guardians gg on gg.id = sg.guardian_id where sg.student_id = s.id order by sg.is_primary desc, sg.guardian_id limit 1) phone
      from _students s left join _enrollments e on e.student_id = s.id and e.year_id = y
     where s.deleted_at is null and ((s.last_name || ' ' || s.first_name) ilike '%' || q || '%' or (s.first_name || ' ' || s.last_name) ilike '%' || q || '%' or s.student_code ilike '%' || q || '%')
     order by (e.student_id is null), s.last_name, s.first_name limit 10) z), '[]'::jsonb);
end $$;

-- Everything the payment form needs about one learner.
create or replace function _pay_learner(p_student bigint) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare y bigint := _p_year(null); s _students; v_due numeric; v_paid numeric; res jsonb;
begin
  perform _fin_check();
  select * into s from _students where id = p_student and deleted_at is null;
  if s.id is null then raise exception 'NOT_FOUND: learner not found'; end if;
  select coalesce(sum(amount - waived_amount), 0) into v_due from _fees where student_id = s.id and year_id = y and status = 'active';
  select coalesce(sum(amount), 0) into v_paid from _payments where student_id = s.id and year_id = y and status = 'valid';
  select jsonb_build_object(
    'year', (select jsonb_build_object('id', id, 'name', name) from _years where id = y),
    'student', jsonb_build_object('id', s.id, 'code', s.student_code, 'name', btrim(s.last_name || ' ' || s.first_name),
        'class_name', _p_class_name((select class_id from _enrollments where student_id = s.id and year_id = y), y)),
    'guardian', (select jsonb_build_object('name', btrim(coalesce(gg.first_name, '') || ' ' || coalesce(gg.last_name, '')), 'phone', gg.phone)
                   from _student_guardians sg join _guardians gg on gg.id = sg.guardian_id where sg.student_id = s.id order by sg.is_primary desc, sg.guardian_id limit 1),
    'due', v_due, 'paid', v_paid, 'balance', v_due - v_paid,
    -- money on the account that is not yet attached to a fee; it is applied to the oldest fee when the next payment is recorded
    'credit', greatest(v_paid - (select coalesce(sum(pa.amount), 0) from _payment_allocations pa join _payments pp on pp.id = pa.payment_id and pp.status = 'valid' where pp.student_id = s.id and pp.year_id = y), 0),
    'fees', coalesce((select jsonb_agg(jsonb_build_object('fee_id', fee_id, 'name', fee_name, 'term', term_name, 'due_date', due_date, 'amount', amount - waived, 'paid', paid, 'outstanding', outstanding)) from _pay_open_fees(s.id, y)), '[]'::jsonb),
    'recent', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'receipt_no', receipt_no, 'paid_on', paid_on, 'amount', amount, 'method', method, 'status', status) order by id desc)
                          from (select * from _payments where student_id = s.id and year_id = y and kind = 'receipt' order by id desc limit 5) r), '[]'::jsonb)
  ) into res;
  return res;
end $$;

-- Record one payment. p_alloc (optional) is the accountant's own choice: [{"fee_id":1,"amount":20000}, ...]
-- Whatever is not chosen is shared out oldest-first; anything left over stays as credit on the account.
create or replace function _pay_record(p_student bigint, p_amount text, p_method text, p_reference text default null,
                                       p_paid_on date default null, p_notes text default null, p_alloc jsonb default null) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare y bigint := _p_year(null); yr _years; amt numeric; ref text := nullif(btrim(coalesce(p_reference, '')), ''); d date := coalesce(p_paid_on, _att_today());
        pid bigint; rno text; prefix text; seq int; a jsonb; fid bigint; fam numeric; chosen numeric := 0; open_amt numeric; me text; dup text;
begin
  perform _fin_check();
  select * into yr from _years where id = y;
  if not yr.is_active then raise exception 'LOCKED: payments are recorded only in the active year'; end if;
  if not exists (select 1 from _students where id = p_student and deleted_at is null) then raise exception 'NOT_FOUND: learner not found'; end if;
  if coalesce(p_amount, '') !~ '^[0-9 ,]+$' then raise exception 'INVALID: the amount must be a whole number of francs'; end if;
  amt := regexp_replace(p_amount, '[ ,]', '', 'g')::numeric;
  if amt <= 0 then raise exception 'INVALID: the amount must be more than 0'; end if;
  if amt > 100000000 then raise exception 'INVALID: that amount looks too large, please check it'; end if;
  if p_method not in ('cash', 'mobile_money', 'bank_transfer') then raise exception 'INVALID: choose Cash, Mobile Money or Bank Transfer'; end if;
  if p_method <> 'cash' and ref is null then raise exception 'INVALID: a reference is needed for Mobile Money and Bank Transfer'; end if;
  if d > _att_today() then raise exception 'INVALID: the payment date cannot be in the future'; end if;
  if yr.start_date is not null and d < yr.start_date then raise exception 'INVALID: the payment date is before the year started'; end if;
  -- the same payment pressed twice within two minutes
  select receipt_no into dup from _payments where student_id = p_student and year_id = y and kind = 'receipt' and status = 'valid' and amount = amt
     and method = p_method and paid_on = d and coalesce(reference, '') = coalesce(ref, '') and created_at > now() - interval '2 minutes' limit 1;
  if dup is not null then raise exception 'DUPLICATE: this looks like the payment just saved (%). Open it in Receipts.', dup; end if;
  -- a reference must not be reused by another payment
  if ref is not null and exists (select 1 from _payments where kind = 'receipt' and status = 'valid' and method = p_method and lower(reference) = lower(ref)) then
    raise exception 'DUPLICATE: the reference % is already used by another payment', ref;
  end if;
  select name into me from _users where id = _caller_id();

  perform pg_advisory_xact_lock(hashtext('receipt_no'));
  prefix := 'RCP-' || to_char(_att_today(), 'YYYYMMDD') || '-';
  select coalesce(max(substring(receipt_no from length(prefix) + 1)::int), 0) + 1 into seq from _payments where receipt_no like prefix || '%';
  rno := prefix || lpad(seq::text, 4, '0');
  insert into _payments (receipt_no, student_id, year_id, amount, kind, method, reference, paid_on, received_by, recorded_by, notes)
    values (rno, p_student, y, amt, 'receipt', p_method, ref, d, me, _caller_id(), nullif(btrim(coalesce(p_notes, '')), '')) returning id into pid;

  -- the accountant's own choice first
  if p_alloc is not null and jsonb_typeof(p_alloc) = 'array' then
    for a in select * from jsonb_array_elements(p_alloc) loop
      fid := (a->>'fee_id')::bigint; fam := coalesce((a->>'amount')::numeric, 0);
      if fam <= 0 then continue; end if;
      select outstanding into open_amt from _pay_open_fees(p_student, y) where fee_id = fid;
      if open_amt is null then raise exception 'INVALID: a chosen fee does not belong to this learner'; end if;
      if fam > open_amt then raise exception 'INVALID: a chosen amount is more than what is still due on that fee'; end if;
      chosen := chosen + fam;
      if chosen > amt then raise exception 'INVALID: the chosen amounts are more than the payment'; end if;
      insert into _payment_allocations (payment_id, fee_id, amount) values (pid, fid, fam);
    end loop;
  end if;
  perform _pay_sweep(p_student, y);
  return jsonb_build_object('payment_id', pid, 'receipt_no', rno);
end $$;

-- The receipt as it stood when the payment was made (so a reprint never changes).
create or replace function _receipt_get(p_payment bigint) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare p _payments; s _students; due numeric; paid numeric; res jsonb;
begin
  perform _fin_check();
  select * into p from _payments where id = p_payment;
  if p.id is null then raise exception 'NOT_FOUND: receipt not found'; end if;
  select * into s from _students where id = p.student_id;
  select coalesce(sum(amount - waived_amount), 0) into due from _fees where student_id = p.student_id and year_id = p.year_id and status = 'active';
  select coalesce(sum(amount), 0) into paid from _payments where student_id = p.student_id and year_id = p.year_id and status = 'valid' and id <= p.id;
  select jsonb_build_object(
    'id', p.id, 'receipt_no', p.receipt_no, 'kind', p.kind, 'status', p.status, 'paid_on', p.paid_on, 'created_at', p.created_at,
    'method', p.method, 'reference', p.reference, 'amount', p.amount, 'received_by', p.received_by, 'notes', p.notes,
    'school', jsonb_build_object(
      'name', coalesce((select value from _settings where key = 'school_name'), 'ECOLE LA FONTAINE'),
      'motto', coalesce((select value from _settings where key = 'school_motto'), ''),
      'location', coalesce((select value from _settings where key = 'school_location'), 'Rubavu, Rwanda'),
      'phone', coalesce((select value from _settings where key = 'school_phone'), '')),
    'year', (select name from _years where id = p.year_id),
    'student', jsonb_build_object('code', s.student_code, 'name', btrim(s.last_name || ' ' || s.first_name),
        'class_name', _p_class_name((select class_id from _enrollments where student_id = s.id and year_id = p.year_id), p.year_id)),
    'guardian', (select btrim(coalesce(gg.first_name, '') || ' ' || coalesce(gg.last_name, '')) from _student_guardians sg join _guardians gg on gg.id = sg.guardian_id
                  where sg.student_id = s.id order by sg.is_primary desc, sg.guardian_id limit 1),
    'fees', coalesce((select jsonb_agg(jsonb_build_object('name', ft.name, 'term', t.name, 'amount', f.amount - f.waived_amount,
                 'paid', coalesce((select sum(pa.amount) from _payment_allocations pa join _payments pp on pp.id = pa.payment_id and pp.status = 'valid' and pp.id <= p.id where pa.fee_id = f.id), 0))
               order by f.due_date nulls last, t.term_number nulls last, ft.sort_order, f.id)
               from _fees f join _fee_types ft on ft.id = f.fee_type_id left join _terms t on t.id = f.term_id
              where f.student_id = p.student_id and f.year_id = p.year_id and f.status = 'active'), '[]'::jsonb),
    'totals', jsonb_build_object('fees', due, 'paid_to_date', paid, 'remaining', greatest(due - paid, 0), 'credit', greatest(paid - due, 0)),
    'prints', (select count(*) from _receipt_prints where payment_id = p.id)
  ) into res;
  return res;
end $$;

-- Printing is recorded. The first print is the original, every later one is marked DUPLICATE.
create or replace function _receipt_print(p_payment bigint) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare n int;
begin
  perform _fin_check();
  if not exists (select 1 from _payments where id = p_payment and kind = 'receipt') then raise exception 'NOT_FOUND: receipt not found'; end if;
  insert into _receipt_prints (payment_id, printed_by) values (p_payment, _caller_id());
  select count(*) into n from _receipt_prints where payment_id = p_payment;
  insert into _audit_log (user_id, role, action, entity, entity_id, detail)
    values (_caller_id(), _role(), 'print', '_payments', p_payment::text, jsonb_build_object('copy', n));
  return jsonb_build_object('copy_no', n, 'is_duplicate', n > 1);
end $$;

-- Receipts list with totals by method (the day's cash count).
create or replace function _receipts_list(p_year bigint default null, p_q text default null, p_method text default null, p_from date default null,
                                          p_to date default null, p_status text default 'valid', p_limit int default 50, p_offset int default 0) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare y bigint := _p_year(p_year); q text := nullif(btrim(coalesce(p_q, '')), '');
begin
  perform _fin_check();
  return (with r as (
    select p.id, p.receipt_no, p.paid_on, p.amount, p.method, p.reference, p.received_by, p.status, p.student_id,
           s.student_code code, btrim(s.last_name || ' ' || s.first_name) name, _p_class_name(e.class_id, y) class_name,
           (select count(*) from _receipt_prints x where x.payment_id = p.id) prints
      from _payments p join _students s on s.id = p.student_id left join _enrollments e on e.student_id = s.id and e.year_id = y
     where p.year_id = y and p.kind = 'receipt'
       and (p_status is null or p_status = 'all' or p.status = p_status)
       and (p_method is null or p_method = '' or p.method = p_method)
       and (p_from is null or p.paid_on >= p_from) and (p_to is null or p.paid_on <= p_to)
       and (q is null or p.receipt_no ilike '%' || q || '%' or s.student_code ilike '%' || q || '%' or (s.last_name || ' ' || s.first_name) ilike '%' || q || '%' or coalesce(p.reference, '') ilike '%' || q || '%'))
  select jsonb_build_object(
    'year', (select jsonb_build_object('id', id, 'name', name) from _years where id = y),
    'totals', jsonb_build_object('count', count(*) filter (where status = 'valid'), 'amount', coalesce(sum(amount) filter (where status = 'valid'), 0),
        'cash', coalesce(sum(amount) filter (where status = 'valid' and method = 'cash'), 0),
        'mobile_money', coalesce(sum(amount) filter (where status = 'valid' and method = 'mobile_money'), 0),
        'bank_transfer', coalesce(sum(amount) filter (where status = 'valid' and method = 'bank_transfer'), 0),
        'reversed', count(*) filter (where status = 'reversed')),
    'total_rows', count(*),
    'rows', coalesce((select jsonb_agg(to_jsonb(z)) from (select * from r order by paid_on desc, id desc limit least(greatest(coalesce(p_limit, 50), 1), 200) offset greatest(coalesce(p_offset, 0), 0)) z), '[]'::jsonb))
  from r);
end $$;

grant execute on function _pay_open_fees(bigint, bigint), _pay_sweep(bigint, bigint), _pay_find(text), _pay_learner(bigint),
  _pay_record(bigint, text, text, text, date, text, jsonb), _receipt_get(bigint), _receipt_print(bigint),
  _receipts_list(bigint, text, text, date, date, text, int, int) to anon, authenticated;

commit;
notify pgrst, 'reload schema';
select 'ok: 028_payments' as result;
