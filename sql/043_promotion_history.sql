-- 043  Promotion history from before this system: copied once, read-only, shown at the bottom of the Promotion page.
-- Run after 032. Safe to run twice (rows already copied are skipped). Reads the old `promotions` table; never changes it.
begin;
set search_path = public, extensions;

create table if not exists _promotion_history_legacy (
  old_id          integer primary key,
  batch_name      text not null,
  promotion_date  date,
  promoted_count  integer not null default 0,
  graduated_count integer not null default 0,
  rolled_back     boolean not null default false,
  details         jsonb not null default '[]'::jsonb,
  copied_at       timestamptz not null default now()
);
alter table _promotion_history_legacy enable row level security;
revoke all on _promotion_history_legacy from anon, authenticated;

do $$ begin
  if to_regclass('public.promotions') is not null then
    insert into _promotion_history_legacy (old_id, batch_name, promotion_date, promoted_count, graduated_count, rolled_back, details)
    select p.id, p.batch_name, p.promotion_date, coalesce(p.promoted_count, 0), coalesce(p.graduated_count, 0), coalesce(p.rolled_back, false),
           case when p.details is not null and p.details ~ '^\s*\[' then p.details::jsonb else '[]'::jsonb end
      from promotions p
    on conflict (old_id) do nothing;
  end if;
end $$;

create or replace function _promo_history_legacy() returns jsonb language plpgsql stable security definer set search_path = public, extensions as $$
begin
  if _role() not in ('super_admin', 'admin') then raise exception 'NOT_ALLOWED: promotion history is for administrators'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
    'id', h.old_id, 'name', h.batch_name, 'date', h.promotion_date, 'promoted', h.promoted_count, 'graduated', h.graduated_count, 'rolled_back', h.rolled_back,
    'classes', coalesce((select jsonb_agg(jsonb_build_object('class', coalesce(c.name, 'Class ' || x.fc), 'to', coalesce(t.name, case when x.grads > 0 then 'Graduated' else '—' end), 'promoted', x.moved, 'graduated', x.grads) order by coalesce(c.sort_order, 999), x.fc)
      from (select (e->>'from_class_id')::bigint fc, (e->>'to_class_id')::bigint tc, count(*) filter (where coalesce((e->>'graduated')::boolean, false) = false) moved, count(*) filter (where coalesce((e->>'graduated')::boolean, false)) grads
              from jsonb_array_elements(h.details) e group by 1, 2) x
      left join _classes c on c.id = x.fc left join _classes t on t.id = x.tc), '[]'::jsonb)
  ) order by h.promotion_date desc nulls last, h.old_id desc) from _promotion_history_legacy h), '[]'::jsonb);
end $$;
grant execute on function _promo_history_legacy() to anon, authenticated;

commit;
notify pgrst, 'reload schema';
select 'ok: 043_promotion_history' as result;
