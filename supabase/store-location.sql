-- 매장 위치 연결용 추가 SQL. Supabase 대시보드 > SQL Editor에서 실행한다. 여러 번 실행해도 안전하다.
-- 기존 행은 바꾸지 않는다. 새 컬럼은 비어 있고, 화면은 주소/가게명 검색으로 대체된다.

alter table public.stores
  add column if not exists address_detail text,
  add column if not exists lat double precision,
  add column if not exists lng double precision;

-- 상품은 등록 시점의 매장 위치를 함께 보관한다. (고객은 stores를 직접 읽지 않는다)
alter table public.deals
  add column if not exists store_address_detail text,
  add column if not exists store_lat double precision,
  add column if not exists store_lng double precision;

grant select (store_address_detail, store_lat, store_lng) on public.deals to anon, authenticated;
grant insert (store_address_detail, store_lat, store_lng) on public.deals to authenticated;

-- 사장님은 본인 가게만 조회/등록/수정한다.
alter table public.stores enable row level security;
grant select, insert on public.stores to authenticated;
grant update (name, address, address_detail, phone, lat, lng) on public.stores to authenticated;

drop policy if exists "stores_select_own" on public.stores;
create policy "stores_select_own" on public.stores for select to authenticated
  using (owner_id = auth.uid());

drop policy if exists "stores_insert_own" on public.stores;
create policy "stores_insert_own" on public.stores for insert to authenticated
  with check (owner_id = auth.uid());

drop policy if exists "stores_update_own" on public.stores;
create policy "stores_update_own" on public.stores for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- API가 새 컬럼을 바로 인식하게 한다.
notify pgrst, 'reload schema';
