-- 상품(deals) 수정과 마감 처리를 본인 가게 사장님에게만 허용한다.
-- Supabase SQL Editor에서 그대로 실행한다. 오류가 나면 아무것도 바뀌지 않고, 여러 번 실행해도 안전하다.

begin;
set local lock_timeout = '5s';

-- 1) 고객 픽업 신청 RPC는 deals 수량을 줄인다. 아래 제한에 걸릴 상태라면 중단한다.
do $$
declare
  fn record;
  found_fn boolean := false;
begin
  for fn in
    select p.oid::regprocedure as signature,
           p.prosecdef
             and (r.rolsuper or r.rolbypassrls or (p.proowner = c.relowner and not c.relforcerowsecurity))
             and has_table_privilege(p.proowner, c.oid, 'UPDATE') as safe
    from pg_proc p
    join pg_roles r on r.oid = p.proowner
    cross join pg_class c
    where p.pronamespace = 'public'::regnamespace
      and p.proname = 'create_pickup_and_close'
      and c.oid = 'public.deals'::regclass
  loop
    found_fn := true;
    if not fn.safe then
      raise exception '중단: %가 deals 권한 제한의 영향을 받아 픽업 신청이 실패할 수 있습니다.', fn.signature;
    end if;
  end loop;
  if not found_fn then
    raise exception '중단: public.create_pickup_and_close 함수를 찾지 못했습니다.';
  end if;
end $$;

alter table public.deals enable row level security;

-- 2) 수정할 수 있는 컬럼만 연다. store_id 등 소유 관계와 매장 정보는 바꿀 수 없다.
revoke update on table public.deals from public, anon, authenticated;
grant update (
  category, title, description, original_price, sale_price, quantity,
  pickup_start, closes_at, image_url, is_closed
) on public.deals to authenticated;

-- 3) 본인 가게 상품만 수정한다.
drop policy if exists "deals_update_own_store" on public.deals;
create policy "deals_update_own_store" on public.deals
  for update to authenticated
  using (
    exists (select 1 from public.stores s where s.id = deals.store_id and s.owner_id = (select auth.uid()))
  )
  with check (
    exists (select 1 from public.stores s where s.id = deals.store_id and s.owner_id = (select auth.uid()))
  );

-- 4) 기존에 넓은 UPDATE/ALL 정책(using true 등)이 있어도 본인 가게로 제한한다.
--    허용 정책끼리는 OR로 합쳐지지만 RESTRICTIVE 정책은 항상 함께 만족해야 하므로,
--    조회·등록에도 쓰일 수 있는 기존 정책을 지우지 않아도 된다.
drop policy if exists "deals_update_only_own_store" on public.deals;
create policy "deals_update_only_own_store" on public.deals
  as restrictive for update to authenticated
  using (
    exists (select 1 from public.stores s where s.id = deals.store_id and s.owner_id = (select auth.uid()))
  )
  with check (
    exists (select 1 from public.stores s where s.id = deals.store_id and s.owner_id = (select auth.uid()))
  );

commit;

-- 결과 확인: 두 deals_update_* 정책이 보이면 적용된 것이다.
select policyname, permissive, cmd, roles, qual, with_check
from pg_policies
where schemaname = 'public' and tablename = 'deals'
order by cmd, policyname;
