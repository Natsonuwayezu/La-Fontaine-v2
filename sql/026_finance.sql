-- 026_finance.sql
-- Stage 9: the money tables, plus what the Fee structure and Balances pages need. TEST database only. Run after 025. Safe to run twice.
-- Money rules (see docs/13_FINANCE_DESIGN.md):
--   * a receipt is never edited or deleted; a mistake is fixed by a reversal
--   * "paid" is never typed on a fee line: it is worked out from the receipts (through _payment_allocations)
--   * balance = fee lines (after waivers) - valid receipts; below zero means the learner has paid ahead (credit)
--   * amounts are whole francs
-- Who: super administrator, administrator and accountant can look. Only the super administrator changes fee types and prices.
begin;

-- ───────── 1. tables ─────────
create table if not exists _fee_types (
  id          bigserial primary key,
  name        text not null unique,
  kind        text,
  frequency   text not null default 'termly' check (frequency in ('termly', 'yearly', 'once')),
  is_mandatory boolean not null default true,
  is_retired  boolean not null default false,
  sort_order  integer not null default 100,
  old_id      bigint unique,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists _fee_prices (
  id          bigserial primary key,
  fee_type_id bigint not null references _fee_types(id),
  class_id    bigint not null references _classes(id),
  year_id     bigint not null references _years(id),
  amount      numeric(12, 0) not null check (amount >= 0),
  old_id      bigint unique,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (fee_type_id, class_id, year_id)
);

create table if not exists _fees (
  id            bigserial primary key,
  student_id    bigint not null references _students(id),
  year_id       bigint not null references _years(id),
  term_id       bigint references _terms(id),
  fee_type_id   bigint not null references _fee_types(id),
  amount        numeric(12, 0) not null check (amount >= 0),
  waived_amount numeric(12, 0) not null default 0,
  waiver_reason text,
  due_date      date,
  status        text not null default 'active' check (status in ('active', 'cancelled')),
  cancel_reason text,
  needs_review  boolean not null default false,
  notes         text,
  old_id        bigint unique,
  created_by    bigint references _users(id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check (waived_amount >= 0 and waived_amount <= amount)
);
create index if not exists _fees_student on _fees (student_id, year_id);
create index if not exists _fees_year_term on _fees (year_id, term_id);

create table if not exists _payments (
  id          bigserial primary key,
  receipt_no  text not null unique,
  student_id  bigint not null references _students(id),
  year_id     bigint not null references _years(id),
  amount      numeric(12, 0) not null check (amount > 0),
  kind        text not null default 'receipt' check (kind in ('receipt', 'carried_over')),
  method      text check (method in ('cash', 'mobile_money', 'bank_transfer')),
  reference   text,
  paid_on     date not null default current_date,
  received_by text,
  recorded_by bigint references _users(id),
  status      text not null default 'valid' check (status in ('valid', 'reversed')),
  notes       text,
  old_id      bigint unique,
  created_at  timestamptz not null default now(),
  check (kind = 'carried_over' or method is not null)
);
create index if not exists _payments_student on _payments (student_id, year_id);
create index if not exists _payments_day on _payments (paid_on);

create table if not exists _payment_allocations (
  id          bigserial primary key,
  payment_id  bigint not null references _payments(id),
  fee_id      bigint not null references _fees(id),
  amount      numeric(12, 0) not null check (amount > 0),
  unique (payment_id, fee_id)
);
create index if not exists _alloc_fee on _payment_allocations (fee_id);

create table if not exists _payment_reversals (
  id           bigserial primary key,
  payment_id   bigint not null unique references _payments(id),
  reason       text not null check (char_length(btrim(reason)) >= 3),
  requested_by bigint references _users(id),
  approved_by  bigint references _users(id),
  created_at   timestamptz not null default now()
);

create table if not exists _fee_requests (
  id           bigserial primary key,
  kind         text not null check (kind in ('waiver', 'cancel_fee', 'reverse_payment')),
  student_id   bigint not null references _students(id),
  fee_id       bigint references _fees(id),
  payment_id   bigint references _payments(id),
  amount       numeric(12, 0),
  reason       text not null,
  status       text not null default 'pending' check (status in ('pending', 'approved', 'refused')),
  requested_by bigint references _users(id),
  decided_by   bigint references _users(id),
  decided_at   timestamptz,
  decision_note text,
  old_id       bigint unique,
  created_at   timestamptz not null default now()
);

do $$ declare t text; begin
  foreach t in array array['_fee_types', '_fee_prices', '_fees', '_payments', '_payment_allocations', '_payment_reversals', '_fee_requests'] loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from anon, authenticated', t);
    execute format('revoke all on sequence %I from anon, authenticated', t || '_id_seq');
  end loop;
end $$;

-- ───────── 2. guards ─────────
-- a receipt cannot be deleted, and only its status may change (that is what a reversal does)
create or replace function _guard_payment() returns trigger language plpgsql security definer set search_path = public, extensions as $$
begin
  if coalesce(current_setting('elf.apply_edit', true), 'off') = 'on' then return coalesce(NEW, OLD); end if;
  if TG_OP = 'DELETE' then raise exception 'LOCKED: a receipt cannot be deleted. Reverse it instead.'; end if;
  if TG_OP = 'UPDATE' and (to_jsonb(NEW) - 'status') <> (to_jsonb(OLD) - 'status') then raise exception 'LOCKED: a receipt cannot be edited. Reverse it instead.'; end if;
  return NEW;
end $$;
drop trigger if exists _payments_immutable on _payments;
create trigger _payments_immutable before update or delete on _payments for each row execute function _guard_payment();

-- money belongs to the active year; a closed or old year refuses changes (a correction goes through Approvals)
drop trigger if exists _payments_guard on _payments;
create trigger _payments_guard before insert or update or delete on _payments for each row execute function _guard_locked('year_id', '', 'year');
drop trigger if exists _fees_guard on _fees;
create trigger _fees_guard before insert or update or delete on _fees for each row execute function _guard_locked('year_id', '', 'year');
-- prices may be prepared for a coming year; only a CLOSED year refuses them
drop trigger if exists _fee_prices_guard on _fee_prices;
create trigger _fee_prices_guard before insert or update or delete on _fee_prices for each row execute function _guard_locked_profile();

do $$ declare t text; begin
  foreach t in array array['_fee_types', '_fee_prices', '_fees'] loop
    execute format('drop trigger if exists %I on %I', t || '_touch', t);
    execute format('create trigger %I before update on %I for each row execute function _touch_updated_at()', t || '_touch', t);
  end loop;
  foreach t in array array['_fee_types', '_fee_prices', '_fees', '_payments', '_payment_reversals', '_fee_requests'] loop
    execute format('drop trigger if exists %I on %I', t || '_audit', t);
    execute format('create trigger %I after insert or update or delete on %I for each row execute function _audit_trigger()', t || '_audit', t);
  end loop;
end $$;

-- ───────── 3. who may look ─────────
create or replace function _fin_check(p_edit boolean default false) returns void
language plpgsql stable security definer set search_path = public, extensions as $$
begin
  if _role() not in ('super_admin', 'admin', 'accountant') then raise exception 'NOT_ALLOWED: finance is for the accountant and the administrators'; end if;
  if p_edit and _role() <> 'super_admin' then raise exception 'NOT_ALLOWED: only the super administrator can change fee types and prices'; end if;
end $$;

-- ───────── 4. Fee structure ─────────
create or replace function _fee_structure(p_year bigint default null) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare y bigint := _p_year(p_year); yr _years;
begin
  perform _fin_check();
  select * into yr from _years where id = y;
  return jsonb_build_object(
    'year', jsonb_build_object('id', yr.id, 'name', yr.name, 'is_active', yr.is_active, 'is_locked', yr.is_locked),
    'years', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'is_active', is_active, 'is_locked', is_locked) order by id desc) from _years), '[]'::jsonb),
    'can_edit', _role() = 'super_admin' and not coalesce(yr.is_locked, false),
    'classes', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', _p_class_name(c.id, y), 'level', c.level) order by c.sort_order, c.id)
                          from _class_years cy join _classes c on c.id = cy.class_id where cy.year_id = y), '[]'::jsonb),
    'types', coalesce((
      select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'kind', t.kind, 'frequency', t.frequency, 'is_mandatory', t.is_mandatory, 'is_retired', t.is_retired, 'sort_order', t.sort_order,
               'prices', coalesce((select jsonb_object_agg(p.class_id::text, p.amount) from _fee_prices p where p.fee_type_id = t.id and p.year_id = y), '{}'::jsonb),
               'lines', (select count(*) from _fees f where f.fee_type_id = t.id and f.year_id = y and f.status = 'active'),
               'billed', coalesce((select sum(f.amount - f.waived_amount) from _fees f where f.fee_type_id = t.id and f.year_id = y and f.status = 'active'), 0),
               'used_years', coalesce((select jsonb_agg(distinct f.year_id) from _fees f where f.fee_type_id = t.id), '[]'::jsonb))
             order by t.is_retired, t.sort_order, t.id) from _fee_types t), '[]'::jsonb));
end $$;

create or replace function _fee_type_save(p jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare id_ bigint := nullif(p ->> 'id', '')::bigint; nm text := btrim(coalesce(p ->> 'name', '')); fr text := coalesce(nullif(p ->> 'frequency', ''), 'termly'); r _fee_types;
begin
  perform _fin_check(true);
  if char_length(nm) < 2 then raise exception 'INVALID: give the fee type a name'; end if;
  if fr not in ('termly', 'yearly', 'once') then raise exception 'INVALID: how often must be termly, yearly or once'; end if;
  if exists (select 1 from _fee_types where lower(name) = lower(nm) and id is distinct from id_) then raise exception 'INVALID: there is already a fee type called %', nm; end if;
  if id_ is null then
    insert into _fee_types (name, kind, frequency, is_mandatory, is_retired, sort_order)
      values (nm, nullif(btrim(coalesce(p ->> 'kind', '')), ''), fr, coalesce((p ->> 'is_mandatory')::boolean, true), false, coalesce(nullif(p ->> 'sort_order', '')::int, 100)) returning * into r;
  else
    update _fee_types set name = nm, kind = nullif(btrim(coalesce(p ->> 'kind', '')), ''), frequency = fr, is_mandatory = coalesce((p ->> 'is_mandatory')::boolean, is_mandatory),
           is_retired = coalesce((p ->> 'is_retired')::boolean, is_retired), sort_order = coalesce(nullif(p ->> 'sort_order', '')::int, sort_order) where id = id_ returning * into r;
    if not found then raise exception 'NOT_FOUND: that fee type does not exist'; end if;
  end if;
  return jsonb_build_object('id', r.id);
end $$;

-- empty amount removes the price; otherwise whole francs
create or replace function _fee_price_save(p_type bigint, p_class bigint, p_year bigint, p_amount text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare a numeric;
begin
  perform _fin_check(true);
  if not exists (select 1 from _class_years where class_id = p_class and year_id = p_year) then raise exception 'INVALID: that class is not in this year'; end if;
  if nullif(btrim(coalesce(p_amount, '')), '') is null then
    delete from _fee_prices where fee_type_id = p_type and class_id = p_class and year_id = p_year;
    return jsonb_build_object('removed', true);
  end if;
  a := replace(replace(btrim(p_amount), ' ', ''), ',', '')::numeric;
  if a < 0 or a <> trunc(a) then raise exception 'INVALID: the price must be a whole number of francs, 0 or more'; end if;
  insert into _fee_prices (fee_type_id, class_id, year_id, amount) values (p_type, p_class, p_year, a)
    on conflict (fee_type_id, class_id, year_id) do update set amount = excluded.amount;
  return jsonb_build_object('amount', a);
exception when invalid_text_representation then raise exception 'INVALID: type the price as a number';
end $$;

-- the same price for every class of the year (or for the classes listed)
create or replace function _fee_price_fill(p_type bigint, p_year bigint, p_amount text, p_classes bigint[] default null) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare c bigint; n int := 0;
begin
  perform _fin_check(true);
  for c in select class_id from _class_years where year_id = p_year and (p_classes is null or class_id = any (p_classes)) loop
    perform _fee_price_save(p_type, c, p_year, p_amount); n := n + 1;
  end loop;
  return jsonb_build_object('classes', n);
end $$;

-- ───────── 5. Balances ─────────
-- p_only: owing | credit | paid | all. p_sort: balance | name | class | recent. With a term chosen, "paid" counts only what was allocated to that term's fees.
create or replace function _fin_balances(p_year bigint default null, p_term bigint default null, p_class bigint default null, p_search text default null,
                                         p_only text default 'owing', p_sort text default 'balance', p_limit int default 60, p_offset int default 0) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare y bigint := _p_year(p_year); res jsonb; q text := nullif(btrim(coalesce(p_search, '')), '');
begin
  perform _fin_check();
  with alloc as (select pa.fee_id, sum(pa.amount) paid from _payment_allocations pa join _payments p on p.id = pa.payment_id and p.status = 'valid' group by 1),
  fee as (select f.student_id, sum(f.amount - f.waived_amount) due, sum(coalesce(a.paid, 0)) alloc_paid, count(*) filter (where f.needs_review) review
            from _fees f left join alloc a on a.fee_id = f.id where f.year_id = y and f.status = 'active' and (p_term is null or f.term_id = p_term) group by 1),
  pay as (select student_id, sum(amount) total, max(paid_on) filter (where kind = 'receipt') last_on from _payments where year_id = y and status = 'valid' group by 1),
  fb (student_id, code, name, status, class_id, class_name, class_sort, due, paid, balance, last_on, guardian, phone, phone2, review) as (
  select s.id, s.student_code, s.last_name || ' ' || s.first_name, case when e.status = 'left' or s.status <> 'Active' then 'left' else 'active' end,
         e.class_id, coalesce(_p_class_name(e.class_id, y), '—'), coalesce(c.sort_order, 999),
         coalesce(fee.due, 0), case when p_term is null then coalesce(pay.total, 0) else coalesce(fee.alloc_paid, 0) end,
         coalesce(fee.due, 0) - case when p_term is null then coalesce(pay.total, 0) else coalesce(fee.alloc_paid, 0) end, pay.last_on,
         g.name, g.phone, g.phone2, coalesce(fee.review, 0)::int
    from _students s
    left join _enrollments e on e.student_id = s.id and e.year_id = y
    left join _classes c on c.id = e.class_id
    left join fee on fee.student_id = s.id
    left join pay on pay.student_id = s.id
    left join lateral (select btrim(coalesce(gg.first_name, '') || ' ' || coalesce(gg.last_name, '')) name, gg.phone, gg.phone2 from _student_guardians sg join _guardians gg on gg.id = sg.guardian_id
                        where sg.student_id = s.id order by sg.is_primary desc, sg.guardian_id limit 1) g on true
   where s.deleted_at is null and (fee.student_id is not null or (p_term is null and pay.student_id is not null))
     and (p_class is null or e.class_id = p_class)
     and (q is null or (s.last_name || ' ' || s.first_name) ilike '%' || q || '%' or s.student_code ilike '%' || q || '%'))
  select jsonb_build_object(
    'year', (select jsonb_build_object('id', id, 'name', name, 'is_active', is_active) from _years where id = y),
    'term_id', p_term,
    'terms', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'status', t.status) order by t.term_number) from _terms t where t.year_id = y), '[]'::jsonb),
    'classes', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', _p_class_name(c.id, y)) order by c.sort_order, c.id) from _class_years cy join _classes c on c.id = cy.class_id where cy.year_id = y), '[]'::jsonb),
    'totals', (select jsonb_build_object('learners', count(*), 'due', coalesce(sum(due), 0), 'paid', coalesce(sum(paid), 0),
                 'owed', coalesce(sum(balance) filter (where balance > 0), 0), 'credit', coalesce(-sum(balance) filter (where balance < 0), 0),
                 'owing', count(*) filter (where balance > 0), 'in_credit', count(*) filter (where balance < 0), 'review', coalesce(sum(review), 0)) from fb),
    'by_class', coalesce((select jsonb_agg(jsonb_build_object('class_id', class_id, 'name', class_name, 'learners', n, 'due', due, 'paid', paid, 'owed', owed) order by srt) from (
                   select class_id, class_name, min(class_sort) srt, count(*) n, sum(due) due, sum(paid) paid, coalesce(sum(balance) filter (where balance > 0), 0) owed from fb group by 1, 2) z), '[]'::jsonb),
    'total_rows', (select count(*) from fb where case coalesce(p_only, 'owing') when 'owing' then balance > 0 when 'credit' then balance < 0 when 'paid' then balance = 0 and due > 0 else true end),
    'rows', coalesce((select jsonb_agg(to_jsonb(z)) from (
        select student_id, code, name, status, class_id, class_name, due, paid, balance, last_on as last_payment, guardian, phone, phone2, review
          from fb where case coalesce(p_only, 'owing') when 'owing' then balance > 0 when 'credit' then balance < 0 when 'paid' then balance = 0 and due > 0 else true end
         order by case when p_sort = 'name' then name end, case when p_sort = 'class' then class_sort end, case when p_sort = 'recent' then last_on end desc nulls last,
                  case when coalesce(p_sort, 'balance') = 'balance' then balance end desc nulls last, name
         limit least(greatest(coalesce(p_limit, 60), 1), 500) offset greatest(coalesce(p_offset, 0), 0)) z), '[]'::jsonb)
  ) into res;
  return res;
end $$;

grant execute on function _guard_payment(), _fin_check(boolean), _fee_structure(bigint), _fee_type_save(jsonb), _fee_price_save(bigint, bigint, bigint, text),
  _fee_price_fill(bigint, bigint, text, bigint[]), _fin_balances(bigint, bigint, bigint, text, text, text, int, int) to anon, authenticated;

commit;
notify pgrst, 'reload schema';
select 'ok: 026_finance' as result;
