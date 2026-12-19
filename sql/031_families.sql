-- 031  Families: one place to see a family, its guardians, its children and what it owes together.
-- Run after 012 and 026. Safe to run twice. Administrators change; the accountant can look (without national ID numbers).
begin;

create or replace function _fam_balance(p_student bigint, p_year bigint) returns numeric
language sql stable security definer set search_path = public, extensions as $$
  select coalesce((select sum(amount - waived_amount) from _fees where student_id = p_student and year_id = p_year and status = 'active'), 0)
       - coalesce((select sum(amount) from _payments where student_id = p_student and year_id = p_year and status = 'valid'), 0)
$$;

create or replace function _fam_check() returns void language plpgsql stable security definer set search_path = public, extensions as $$
begin if _role() not in ('super_admin', 'admin', 'accountant') then raise exception 'NOT_ALLOWED: families are for the office'; end if; end $$;

create or replace function _families_list(p_q text default null, p_only text default 'all', p_limit int default 50, p_offset int default 0) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare y bigint := _p_year(null); q text := nullif(btrim(coalesce(p_q, '')), '');
begin
  perform _fam_check();
  return (with f as (
    select fa.id, fa.family_code, coalesce(nullif(fa.name, ''), 'Family ' || fa.id) name, concat_ws(', ', nullif(fa.village, ''), nullif(fa.cell, ''), nullif(fa.sector, '')) place,
           (select count(*) from _students s where s.family_id = fa.id and s.deleted_at is null and s.status = 'Active') children,
           (select count(*) from _students s where s.family_id = fa.id and s.deleted_at is null) all_children,
           coalesce((select sum(_fam_balance(s.id, y)) from _students s where s.family_id = fa.id and s.deleted_at is null), 0) balance,
           coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'name', btrim(g.first_name || ' ' || coalesce(g.last_name, '')), 'phone', g.phone) order by g.id)
                       from (select * from _guardians where family_id = fa.id and is_active order by id limit 3) g), '[]'::jsonb) guardians,
           not exists (select 1 from _guardians g where g.family_id = fa.id and g.is_active and coalesce(g.phone, '') <> '') no_phone
      from _families fa
     where (q is null or fa.name ilike '%' || q || '%' or coalesce(fa.family_code, '') ilike '%' || q || '%'
            or exists (select 1 from _guardians g where g.family_id = fa.id and ((g.first_name || ' ' || coalesce(g.last_name, '')) ilike '%' || q || '%' or coalesce(g.phone, '') like '%' || q || '%' or coalesce(g.phone2, '') like '%' || q || '%'))
            or exists (select 1 from _students s where s.family_id = fa.id and s.deleted_at is null and ((s.first_name || ' ' || s.last_name) ilike '%' || q || '%' or (s.last_name || ' ' || s.first_name) ilike '%' || q || '%' or s.student_code ilike '%' || q || '%'))))
  , g as (select * from f where all_children > 0 and (p_only = 'all' or p_only is null
          or (p_only = 'owing' and balance > 0) or (p_only = 'no_phone' and no_phone) or (p_only = 'many' and children >= 2)))
  select jsonb_build_object(
    'totals', jsonb_build_object('families', (select count(*) from g), 'children', (select coalesce(sum(children), 0) from g), 'owing', (select count(*) from g where balance > 0),
                                 'owed', (select coalesce(sum(balance) filter (where balance > 0), 0) from g), 'no_phone', (select count(*) from g where no_phone), 'many', (select count(*) from g where children >= 2)),
    'rows', coalesce((select jsonb_agg(to_jsonb(z)) from (select * from g order by name, id limit least(greatest(coalesce(p_limit, 50), 1), 200) offset greatest(coalesce(p_offset, 0), 0)) z), '[]'::jsonb)));
end $$;

create or replace function _family_get(p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare y bigint := _p_year(null); fa _families; office boolean := _role() in ('super_admin', 'admin');
begin
  perform _fam_check();
  select * into fa from _families where id = p_id;
  if fa.id is null then raise exception 'NOT_FOUND: family not found'; end if;
  return jsonb_build_object(
    'can_edit', office, 'year', (select jsonb_build_object('id', id, 'name', name) from _years where id = y),
    'family', jsonb_build_object('id', fa.id, 'code', fa.family_code, 'name', fa.name, 'address', fa.address, 'province', fa.province, 'district', fa.district, 'sector', fa.sector, 'cell', fa.cell, 'village', fa.village, 'notes', case when office then fa.notes else null end),
    'guardians', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'first_name', g.first_name, 'last_name', g.last_name, 'phone', g.phone, 'phone2', g.phone2, 'email', g.email,
                    'occupation', g.occupation, 'national_id', case when office then g.national_id else null end, 'is_active', g.is_active,
                    'children', coalesce((select jsonb_agg(jsonb_build_object('student_id', sg.student_id, 'relation', sg.relation, 'is_primary', sg.is_primary)) from _student_guardians sg join _students s on s.id = sg.student_id and s.deleted_at is null where sg.guardian_id = g.id), '[]'::jsonb)) order by g.id)
                  from _guardians g where g.family_id = fa.id), '[]'::jsonb),
    'children', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'code', s.student_code, 'name', btrim(s.last_name || ' ' || s.first_name), 'status', s.status, 'gender', s.gender,
                    'class_name', _p_class_name((select class_id from _enrollments where student_id = s.id and year_id = y), y), 'balance', _fam_balance(s.id, y)) order by s.date_of_birth nulls last, s.id)
                  from _students s where s.family_id = fa.id and s.deleted_at is null), '[]'::jsonb),
    'totals', jsonb_build_object(
      'due', coalesce((select sum(f.amount - f.waived_amount) from _fees f join _students s on s.id = f.student_id where s.family_id = fa.id and s.deleted_at is null and f.year_id = y and f.status = 'active'), 0),
      'paid', coalesce((select sum(p.amount) from _payments p join _students s on s.id = p.student_id where s.family_id = fa.id and s.deleted_at is null and p.year_id = y and p.status = 'valid'), 0)));
end $$;

create or replace function _family_save(p_id bigint, p jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not _is_admin() then raise exception 'NOT_ALLOWED: only an administrator can change a family'; end if;
  if not exists (select 1 from _families where id = p_id) then raise exception 'NOT_FOUND: family not found'; end if;
  update _families set name = coalesce(nullif(btrim(p ->> 'name'), ''), name), address = nullif(btrim(coalesce(p ->> 'address', address, '')), ''),
    province = nullif(btrim(coalesce(p ->> 'province', province, '')), ''), district = nullif(btrim(coalesce(p ->> 'district', district, '')), ''), sector = nullif(btrim(coalesce(p ->> 'sector', sector, '')), ''),
    cell = nullif(btrim(coalesce(p ->> 'cell', cell, '')), ''), village = nullif(btrim(coalesce(p ->> 'village', village, '')), ''), notes = nullif(btrim(coalesce(p ->> 'notes', notes, '')), '')
   where id = p_id;
  return jsonb_build_object('ok', true);
end $$;

-- Change a guardian's details, or add a new guardian to a family and link the chosen children.
create or replace function _guardian_save(p_id bigint, p jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare gid bigint := p_id; fam bigint := nullif(p ->> 'family_id', '')::bigint; v_first text := btrim(coalesce(p ->> 'first_name', '')); c jsonb;
        ph text := nullif(regexp_replace(coalesce(p ->> 'phone', ''), '[^0-9+]', '', 'g'), ''); ph2 text := nullif(regexp_replace(coalesce(p ->> 'phone2', ''), '[^0-9+]', '', 'g'), '');
begin
  if not _is_admin() then raise exception 'NOT_ALLOWED: only an administrator can change a guardian'; end if;
  if v_first = '' then raise exception 'INVALID: the guardian needs a first name'; end if;
  if ph is not null and char_length(ph) < 9 then raise exception 'INVALID: check the phone number'; end if;
  if gid is null then
    if fam is null or not exists (select 1 from _families where id = fam) then raise exception 'INVALID: choose the family'; end if;
    insert into _guardians (family_id, first_name, last_name, national_id, phone, phone2, email, occupation)
      values (fam, v_first, nullif(btrim(coalesce(p ->> 'last_name', '')), ''), nullif(btrim(coalesce(p ->> 'national_id', '')), ''), ph, ph2, nullif(btrim(coalesce(p ->> 'email', '')), ''), nullif(btrim(coalesce(p ->> 'occupation', '')), '')) returning id into gid;
    for c in select * from jsonb_array_elements(coalesce(p -> 'children', '[]'::jsonb)) loop
      if exists (select 1 from _students where id = (c ->> 'student_id')::bigint and family_id = fam) then
        insert into _student_guardians (student_id, guardian_id, relation, is_primary) values ((c ->> 'student_id')::bigint, gid, coalesce(nullif(btrim(c ->> 'relation'), ''), 'Guardian'), false) on conflict do nothing;
      end if;
    end loop;
  else
    if not exists (select 1 from _guardians where id = gid) then raise exception 'NOT_FOUND: guardian not found'; end if;
    update _guardians set first_name = v_first, last_name = nullif(btrim(coalesce(p ->> 'last_name', '')), ''), national_id = nullif(btrim(coalesce(p ->> 'national_id', '')), ''),
      phone = ph, phone2 = ph2, email = nullif(btrim(coalesce(p ->> 'email', '')), ''), occupation = nullif(btrim(coalesce(p ->> 'occupation', '')), ''),
      is_active = coalesce((p ->> 'is_active')::boolean, is_active) where id = gid;
  end if;
  return jsonb_build_object('id', gid);
end $$;

-- Who is the main contact (and how each guardian relates) for one child.
create or replace function _guardian_link(p_guardian bigint, p_student bigint, p_relation text default 'Guardian', p_primary boolean default false, p_remove boolean default false) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not _is_admin() then raise exception 'NOT_ALLOWED: only an administrator can change a guardian'; end if;
  if p_remove then
    delete from _student_guardians where guardian_id = p_guardian and student_id = p_student;
  else
    if not exists (select 1 from _students s join _guardians g on g.family_id = s.family_id where s.id = p_student and g.id = p_guardian) then raise exception 'INVALID: the guardian and the child must belong to the same family'; end if;
    if p_primary then update _student_guardians set is_primary = false where student_id = p_student and guardian_id <> p_guardian; end if;
    insert into _student_guardians (student_id, guardian_id, relation, is_primary) values (p_student, p_guardian, coalesce(nullif(btrim(p_relation), ''), 'Guardian'), coalesce(p_primary, false))
      on conflict (student_id, guardian_id) do update set relation = excluded.relation, is_primary = excluded.is_primary;
  end if;
  return jsonb_build_object('ok', true);
end $$;

grant execute on function _fam_balance(bigint, bigint), _fam_check(), _families_list(text, text, int, int), _family_get(bigint), _family_save(bigint, jsonb), _guardian_save(bigint, jsonb), _guardian_link(bigint, bigint, text, boolean, boolean) to anon, authenticated;

commit;
notify pgrst, 'reload schema';
select 'ok: 031_families' as result;
