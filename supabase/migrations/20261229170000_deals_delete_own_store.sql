-- 본인 가게 상품만, 픽업 신청이 없을 때만 삭제할 수 있게 한다.
-- Supabase SQL Editor에서 그대로 실행한다. 오류가 나면 아무것도 바뀌지 않고, 여러 번 실행해도 안전하다.
-- 이 파일을 실행하는 것만으로 삭제되는 상품은 없다.

begin;
set local lock_timeout = '5s';

alter table public.deals enable row level security;

-- 1) 비로그인 사용자의 삭제를 막고 로그인한 사장님에게만 권한을 준다.
revoke delete on table public.deals from public, anon;
grant delete on table public.deals to authenticated;

-- 2) 본인 가게 상품만 삭제한다.
drop policy if exists "deals_delete_own_store" on public.deals;
create policy "deals_delete_own_store" on public.deals
  for delete to authenticated
  using (
    exists (select 1 from public.stores s where s.id = deals.store_id and s.owner_id = (select auth.uid()))
  );

-- 기존에 넓은 DELETE/ALL 정책이 있어도 본인 가게로 제한한다.
drop policy if exists "deals_delete_only_own_store" on public.deals;
create policy "deals_delete_only_own_store" on public.deals
  as restrictive for delete to authenticated
  using (
    exists (select 1 from public.stores s where s.id = deals.store_id and s.owner_id = (select auth.uid()))
  );

-- 3) 픽업 신청이 있으면 삭제를 거부한다.
--    RLS 조건 대신 트리거로 확인해야, 삭제와 동시에 들어온 신청도 놓치지 않는다.
create or replace function public.prevent_deal_delete_with_pickups()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.pickups p where p.deal_id = old.id) then
    raise exception 'DEAL_HAS_PICKUPS';
  end if;
  return old;
end $$;

revoke all on function public.prevent_deal_delete_with_pickups() from public, anon, authenticated;

-- 앱에서 온 삭제에만 적용한다. 대시보드의 관리자 작업은 막지 않는다.
drop trigger if exists deals_prevent_delete_with_pickups on public.deals;
create trigger deals_prevent_delete_with_pickups
  before delete on public.deals
  for each row
  when (current_user in ('anon', 'authenticated'))
  execute function public.prevent_deal_delete_with_pickups();

commit;

-- 결과 확인: DELETE 정책 2개와 트리거 1개가 보이면 적용된 것이다.
select '정책' as kind, policyname::text as name, permissive || ' ' || cmd as detail
from pg_policies
where schemaname = 'public' and tablename = 'deals' and cmd in ('DELETE', 'ALL')
union all
select '트리거', tgname::text, 'enabled=' || tgenabled::text
from pg_trigger
where tgrelid = 'public.deals'::regclass and not tgisinternal;
