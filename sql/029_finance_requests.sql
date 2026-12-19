-- 029  Waivers, cancellations and reversals (the accountant asks, the super administrator decides), statements and the finance audit.
-- Run after 026, 027 and 028. Safe to run twice.
begin;

create or replace function _fee_net_due(p_fee bigint) returns numeric
language sql stable security definer set search_path = public, extensions as $$
  select f.amount - f.waived_amount - coalesce((select sum(pa.amount) from _payment_allocations pa join _payments p on p.id = pa.payment_id and p.status = 'valid' where pa.fee_id = f.id), 0)
    from _fees f where f.id = p_fee
$$;

-- Ask for a change. kind: waiver | cancel_fee | reverse_payment
create or replace function _req_create(p_kind text, p_student bigint default null, p_fee bigint default null, p_payment bigint default null, p_amount text default null, p_reason text default null) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare y bigint := _p_year(null); f _fees; p _payments; amt numeric; why text := btrim(coalesce(p_reason, '')); sid bigint; rid bigint; open_amt numeric;
begin
  perform _fin_check();
  if char_length(why) < 5 then raise exception 'INVALID: please write the reason (at least 5 letters). The super administrator reads it before deciding.'; end if;
  if p_kind in ('waiver', 'cancel_fee') then
    select * into f from _fees where id = p_fee;
    if f.id is null or f.status <> 'active' then raise exception 'NOT_FOUND: that fee line is not active'; end if;
    if f.year_id <> y then raise exception 'LOCKED: only fees of the active year can be changed'; end if;
    sid := f.student_id; open_amt := _fee_net_due(f.id);
    if exists (select 1 from _fee_requests where fee_id = f.id and status = 'pending' and kind in ('waiver', 'cancel_fee')) then raise exception 'DUPLICATE: this fee already has a request waiting for a decision'; end if;
    if p_kind = 'waiver' then
      if coalesce(p_amount, '') !~ '^[0-9 ,]+$' then raise exception 'INVALID: enter the amount to waive in whole francs'; end if;
      amt := regexp_replace(p_amount, '[ ,]', '', 'g')::numeric;
      if amt <= 0 then raise exception 'INVALID: the amount must be more than 0'; end if;
      if amt > open_amt then raise exception 'INVALID: only % RWF is still due on this fee, so no more than that can be waived', open_amt; end if;
    else
      if open_amt <> f.amount - f.waived_amount then raise exception 'INVALID: this fee already has payments on it. Waive the unpaid part instead.'; end if;
      amt := f.amount - f.waived_amount;
    end if;
  elsif p_kind = 'reverse_payment' then
    select * into p from _payments where id = p_payment;
    if p.id is null or p.kind <> 'receipt' then raise exception 'NOT_FOUND: receipt not found'; end if;
    if p.status <> 'valid' then raise exception 'INVALID: this receipt is already reversed'; end if;
    if p.year_id <> y then raise exception 'LOCKED: only payments of the active year can be reversed'; end if;
    if exists (select 1 from _fee_requests where payment_id = p.id and status = 'pending') then raise exception 'DUPLICATE: this receipt already has a reversal waiting for a decision'; end if;
    sid := p.student_id; amt := p.amount;
  else raise exception 'INVALID: unknown request';
  end if;
  insert into _fee_requests (kind, student_id, fee_id, payment_id, amount, reason, requested_by) values (p_kind, sid, p_fee, p_payment, amt, why, _caller_id()) returning id into rid;
  return jsonb_build_object('id', rid);
end $$;

create or replace function _req_list(p_status text default 'pending', p_kind text default null, p_limit int default 100) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
begin
  perform _fin_check();
  return jsonb_build_object(
    'can_decide', _role() = 'super_admin',
    'counts', (select jsonb_build_object('pending', count(*) filter (where status = 'pending'), 'approved', count(*) filter (where status = 'approved'), 'refused', count(*) filter (where status = 'refused'))
                 from _fee_requests where (p_kind is null or p_kind = '' or kind = p_kind or (p_kind = 'waiver' and kind = 'cancel_fee'))),
    'rows', coalesce((select jsonb_agg(to_jsonb(z)) from (
      select r.id, r.kind, r.status, r.reason, r.amount, r.created_at, r.decided_at, r.decision_note,
             r.student_id, btrim(s.last_name || ' ' || s.first_name) name, s.student_code code,
             (select _p_class_name(e.class_id, e.year_id) from _enrollments e where e.student_id = s.id order by e.year_id desc limit 1) class_name,
             ft.name fee_name, t.name term_name, f.amount - f.waived_amount fee_net, case when f.id is null then null else _fee_net_due(f.id) end fee_due,
             p.receipt_no, p.paid_on, p.method, p.status payment_status,
             (select name from _users where id = r.requested_by) requested_by, (select name from _users where id = r.decided_by) decided_by
        from _fee_requests r join _students s on s.id = r.student_id
        left join _fees f on f.id = r.fee_id left join _fee_types ft on ft.id = f.fee_type_id left join _terms t on t.id = f.term_id
        left join _payments p on p.id = r.payment_id
       where (p_status is null or p_status = 'all' or r.status = p_status)
         and (p_kind is null or p_kind = '' or r.kind = p_kind or (p_kind = 'waiver' and r.kind = 'cancel_fee'))
       order by (r.status = 'pending') desc, coalesce(r.decided_at, r.created_at) desc limit least(greatest(coalesce(p_limit, 100), 1), 300)) z), '[]'::jsonb));
end $$;

-- The super administrator decides. A refusal needs a reason. If the fee or receipt changed since the request, it closes as out of date.
create or replace function _req_decide(p_id bigint, p_approve boolean, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare r _fee_requests; f _fees; p _payments; open_amt numeric; amt numeric; note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if _role() <> 'super_admin' then raise exception 'NOT_ALLOWED: only the super administrator decides these requests'; end if;
  select * into r from _fee_requests where id = p_id for update;
  if r.id is null then raise exception 'NOT_FOUND: request not found'; end if;
  if r.status <> 'pending' then raise exception 'INVALID: this request was already decided'; end if;
  if not p_approve then
    if note is null or char_length(note) < 3 then raise exception 'INVALID: please write why it is refused'; end if;
  elsif r.kind = 'waiver' then
    select * into f from _fees where id = r.fee_id for update;
    if f.id is null or f.status <> 'active' then raise exception 'OUT_OF_DATE: this fee is no longer active. Refuse the request and ask again if needed.'; end if;
    open_amt := _fee_net_due(f.id); amt := coalesce(r.amount, open_amt);
    if amt > open_amt then raise exception 'OUT_OF_DATE: only % RWF is still due on this fee now. Refuse the request and ask again.', open_amt; end if;
    update _fees set waived_amount = waived_amount + amt, waiver_reason = nullif(btrim(coalesce(waiver_reason || '; ', '') || r.reason), '') where id = f.id;
  elsif r.kind = 'cancel_fee' then
    select * into f from _fees where id = r.fee_id for update;
    if f.id is null or f.status <> 'active' or _fee_net_due(f.id) <> f.amount - f.waived_amount then raise exception 'OUT_OF_DATE: this fee has payments on it now. Refuse the request and waive the unpaid part instead.'; end if;
    update _fees set status = 'cancelled', cancel_reason = r.reason where id = f.id;
  elsif r.kind = 'reverse_payment' then
    select * into p from _payments where id = r.payment_id for update;
    if p.id is null or p.status <> 'valid' then raise exception 'OUT_OF_DATE: this receipt is already reversed.'; end if;
    insert into _payment_reversals (payment_id, reason, requested_by, approved_by) values (p.id, r.reason, r.requested_by, _caller_id());
    update _payments set status = 'reversed' where id = p.id;
    perform _pay_sweep(p.student_id, p.year_id);
  end if;
  update _fee_requests set status = case when p_approve then 'approved' else 'refused' end, decided_by = _caller_id(), decided_at = now(), decision_note = note where id = r.id;
  return jsonb_build_object('ok', true, 'kind', r.kind, 'approved', p_approve);
end $$;

-- One learner's account for a year: every fee, every receipt, the balance. Printable for the parent.
create or replace function _statement(p_student bigint, p_year bigint default null) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare y bigint := _p_year(p_year); s _students; res jsonb;
begin
  perform _fin_check();
  select * into s from _students where id = p_student and deleted_at is null;
  if s.id is null then raise exception 'NOT_FOUND: learner not found'; end if;
  select jsonb_build_object(
    'school', jsonb_build_object('name', coalesce((select value from _settings where key = 'school_name'), 'ECOLE LA FONTAINE'), 'motto', coalesce((select value from _settings where key = 'school_motto'), ''),
        'location', coalesce((select value from _settings where key = 'school_location'), 'Rubavu, Rwanda'), 'phone', coalesce((select value from _settings where key = 'school_phone'), '')),
    'year', (select jsonb_build_object('id', id, 'name', name, 'is_active', is_active) from _years where id = y),
    'years', coalesce((select jsonb_agg(jsonb_build_object('id', yy.id, 'name', yy.name) order by yy.id desc) from _years yy
                        where exists (select 1 from _fees where student_id = s.id and year_id = yy.id) or exists (select 1 from _payments where student_id = s.id and year_id = yy.id)), '[]'::jsonb),
    'student', jsonb_build_object('id', s.id, 'code', s.student_code, 'name', btrim(s.last_name || ' ' || s.first_name), 'class_name', _p_class_name((select class_id from _enrollments where student_id = s.id and year_id = y), y)),
    'guardian', (select jsonb_build_object('name', btrim(coalesce(gg.first_name, '') || ' ' || coalesce(gg.last_name, '')), 'phone', gg.phone) from _student_guardians sg join _guardians gg on gg.id = sg.guardian_id where sg.student_id = s.id order by sg.is_primary desc, sg.guardian_id limit 1),
    'fees', coalesce((select jsonb_agg(jsonb_build_object('name', ft.name, 'term', t.name, 'due_date', f.due_date, 'amount', f.amount, 'waived', f.waived_amount, 'paid', coalesce(a.paid, 0), 'due', f.amount - f.waived_amount - coalesce(a.paid, 0), 'review', f.needs_review)
                      order by f.due_date nulls last, t.term_number nulls last, ft.sort_order, f.id)
                 from _fees f join _fee_types ft on ft.id = f.fee_type_id left join _terms t on t.id = f.term_id
                 left join (select pa.fee_id, sum(pa.amount) paid from _payment_allocations pa join _payments p on p.id = pa.payment_id and p.status = 'valid' group by 1) a on a.fee_id = f.id
                where f.student_id = s.id and f.year_id = y and f.status = 'active'), '[]'::jsonb),
    'payments', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'paid_on', p.paid_on, 'receipt_no', p.receipt_no, 'kind', p.kind, 'method', p.method, 'reference', p.reference, 'amount', p.amount, 'status', p.status, 'received_by', p.received_by) order by p.paid_on, p.id)
                 from _payments p where p.student_id = s.id and p.year_id = y), '[]'::jsonb),
    'totals', (select jsonb_build_object('billed', coalesce(sum(f.amount), 0), 'waived', coalesce(sum(f.waived_amount), 0), 'net', coalesce(sum(f.amount - f.waived_amount), 0),
                 'paid', (select coalesce(sum(amount), 0) from _payments where student_id = s.id and year_id = y and status = 'valid'),
                 'balance', coalesce(sum(f.amount - f.waived_amount), 0) - (select coalesce(sum(amount), 0) from _payments where student_id = s.id and year_id = y and status = 'valid'))
                 from _fees f where f.student_id = s.id and f.year_id = y and f.status = 'active')
  ) into res;
  return res;
end $$;

-- Who did what to money: payments, prints, fee changes, requests (administrators only).
create or replace function _fin_audit(p_from date default null, p_to date default null, p_entity text default null, p_q text default null, p_limit int default 100, p_offset int default 0) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare q text := nullif(btrim(coalesce(p_q, '')), '');
begin
  if _role() not in ('super_admin', 'admin') then raise exception 'NOT_ALLOWED: the finance audit is for administrators'; end if;
  return (with a as (
    select l.id, l.at, l.action, l.entity, l.entity_id, l.detail, u.name who, l.role,
           coalesce(btrim(sp.last_name || ' ' || sp.first_name), btrim(sf.last_name || ' ' || sf.first_name), btrim(sr.last_name || ' ' || sr.first_name)) learner,
           p.receipt_no, p.amount pay_amount, p.method, ft.name fee_name, rq.kind req_kind, rq.status req_status, rq.reason req_reason
      from _audit_log l left join _users u on u.id = l.user_id
      left join _payments p on l.entity = '_payments' and l.entity_id ~ '^[0-9]+$' and p.id = l.entity_id::bigint
      left join _students sp on sp.id = p.student_id
      left join _fees f on l.entity = '_fees' and l.entity_id ~ '^[0-9]+$' and f.id = l.entity_id::bigint
      left join _students sf on sf.id = f.student_id left join _fee_types ft on ft.id = f.fee_type_id
      left join _fee_requests rq on l.entity = '_fee_requests' and l.entity_id ~ '^[0-9]+$' and rq.id = l.entity_id::bigint
      left join _students sr on sr.id = rq.student_id
     where l.entity in ('_payments', '_fees', '_fee_prices', '_fee_types', '_fee_requests', '_payment_reversals')
       and (p_entity is null or p_entity = '' or l.entity = p_entity)
       and (p_from is null or l.at >= p_from::timestamptz) and (p_to is null or l.at < (p_to + 1)::timestamptz))
  select jsonb_build_object('total', (select count(*) from a where q is null or concat_ws(' ', who, learner, receipt_no, fee_name, action, req_kind) ilike '%' || q || '%'),
    'rows', coalesce((select jsonb_agg(to_jsonb(z)) from (select * from a where q is null or concat_ws(' ', who, learner, receipt_no, fee_name, action, req_kind) ilike '%' || q || '%'
        order by at desc, id desc limit least(greatest(coalesce(p_limit, 100), 1), 300) offset greatest(coalesce(p_offset, 0), 0)) z), '[]'::jsonb)));
end $$;

grant execute on function _fee_net_due(bigint), _req_create(text, bigint, bigint, bigint, text, text), _req_list(text, text, int), _req_decide(bigint, boolean, text),
  _statement(bigint, bigint), _fin_audit(date, date, text, text, int, int) to anon, authenticated;

commit;
notify pgrst, 'reload schema';
select 'ok: 029_finance_requests' as result;
