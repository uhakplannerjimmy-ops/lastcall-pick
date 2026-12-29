-- pickups(고객 전화번호 포함)를 해당 가게 사장님만 조회하도록 제한한다.
-- 실행 전후로 supabase/checks/pickups_access_check.sql을 실행해 결과를 비교한다.
-- 전체가 한 트랜잭션이라 중간에 오류가 나면 아무것도 바뀌지 않는다. 여러 번 실행해도 안전하다.
-- 데이터는 수정하거나 삭제하지 않는다.

begin;
set local lock_timeout = '5s';

-- 1) 사전 검사: 고객의 픽업 신청 RPC가 깨질 상태라면 여기서 중단한다.
do $$
declare
  fn record;
  found_fn boolean := false;
begin
  if to_regclass('public.pickups') is null or to_regclass('public.deals') is null
     or to_regclass('public.stores') is null then
    raise exception '중단: public.pickups, deals, stores 중 없는 테이블이 있습니다.';
  end if;

  for fn in
    select p.oid::regprocedure as signature, p.prosecdef, p.proowner,
           r.rolname, (r.rolsuper or r.rolbypassrls) as bypass,
           c.relowner, c.relforcerowsecurity
    from pg_proc p
    join pg_roles r on r.oid = p.proowner
    cross join pg_class c
    where p.pronamespace = 'public'::regnamespace
      and p.proname = 'create_pickup_and_close'
      and c.oid = 'public.pickups'::regclass
  loop
    found_fn := true;
    if not fn.prosecdef then
      raise exception '중단: %가 SECURITY INVOKER라서 권한을 막으면 픽업 신청이 실패합니다. 함수 정의를 먼저 확인하세요.', fn.signature;
    end if;
    if not (fn.bypass or (fn.proowner = fn.relowner and not fn.relforcerowsecurity)) then
      raise exception '중단: %의 소유자(%)가 pickups RLS의 영향을 받아 픽업 신청이 실패할 수 있습니다.', fn.signature, fn.rolname;
    end if;
    if not has_table_privilege(fn.proowner, 'public.pickups', 'SELECT')
       or not has_table_privilege(fn.proowner, 'public.pickups', 'INSERT') then
      raise exception '중단: %의 소유자(%)에게 pickups 조회/등록 권한이 없습니다.', fn.signature, fn.rolname;
    end if;
  end loop;

  if not found_fn then
    raise exception '중단: public.create_pickup_and_close 함수를 찾지 못했습니다.';
  end if;
end $$;

alter table public.pickups enable row level security;

-- 2) 기존 조회 정책 정리: 이름과 관계없이 public/anon/authenticated에게
--    조회를 허용하는 SELECT·ALL 정책을 제거한다. (허용 정책은 OR로 합쳐져 하나만 남아도 뚫린다)
--    다른 전용 역할의 정책과 제한(RESTRICTIVE) 정책은 건드리지 않는다.
do $$
declare
  pol record;
begin
  for pol in
    select policyname, cmd, roles, qual
    from pg_policies
    where schemaname = 'public' and tablename = 'pickups'
      and permissive = 'PERMISSIVE'
      and cmd in ('SELECT', 'ALL')
      and roles && array['public', 'anon', 'authenticated']::name[]
  loop
    raise notice '정책 제거: % (%, %, using %)', pol.policyname, pol.cmd, pol.roles, pol.qual;
    execute format('drop policy %I on public.pickups', pol.policyname);
  end loop;
end $$;

-- 3) 테이블 직접 접근 차단. 픽업 등록은 SECURITY DEFINER RPC로만 하므로 쓰기 권한도 필요 없다.
--    쓰기를 남기면 deal_id를 자기 상품으로 바꿔 조회 제한을 우회할 수 있다.
revoke all on table public.pickups from public, anon, authenticated;
grant select on table public.pickups to authenticated;

-- 4) 본인 가게 상품에 들어온 픽업만 조회: pickups.deal_id -> deals.store_id -> stores.owner_id
create policy "pickups_select_own_store" on public.pickups
  for select to authenticated
  using (
    exists (
      select 1
      from public.deals d
      join public.stores s on s.id = d.store_id
      where d.id = pickups.deal_id
        and s.owner_id = (select auth.uid())
    )
  );

-- 5) 사후 검사: 의도한 상태가 아니면 전체를 되돌린다.
do $$
begin
  if has_any_column_privilege('anon', 'public.pickups', 'SELECT') then
    raise exception '중단: anon에게 pickups 조회 권한이 남아 있습니다.';
  end if;
  if not has_table_privilege('authenticated', 'public.pickups', 'SELECT')
     or not has_column_privilege('authenticated', 'public.deals', 'id', 'SELECT')
     or not has_column_privilege('authenticated', 'public.deals', 'store_id', 'SELECT')
     or not has_column_privilege('authenticated', 'public.stores', 'id', 'SELECT')
     or not has_column_privilege('authenticated', 'public.stores', 'owner_id', 'SELECT') then
    raise exception '중단: 사장님 계정에 필요한 조회 권한이 없어 신청자 목록이 깨집니다.';
  end if;
end $$;

commit;
