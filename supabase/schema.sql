-- Supabase 대시보드 > SQL Editor에서 실행한다. 여러 번 실행해도 안전하다.
-- deals 테이블을 이미 만들었다면 pickup_start, closes_at이 timestamptz인지 확인한다.

create table if not exists public.deals (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  store_name text not null,
  category text not null,
  title text not null,
  description text,
  original_price integer not null check (original_price > 0),
  sale_price integer not null check (sale_price > 0),
  quantity integer not null check (quantity > 0),
  pickup_start timestamptz not null,
  closes_at timestamptz not null,
  image_url text,
  is_closed boolean not null default false
);

-- 로그인이 없으므로 anon 키를 가진 누구나 "조회 / 등록 / 마감 처리"를 할 수 있다.
-- 가격·매장명 수정, 마감 취소, 삭제는 막는다.
alter table public.deals enable row level security;
revoke all on public.deals from anon;
grant select, insert on public.deals to anon;
grant update (is_closed) on public.deals to anon;

drop policy if exists "deals_select" on public.deals;
create policy "deals_select" on public.deals for select to anon using (true);

drop policy if exists "deals_insert" on public.deals;
create policy "deals_insert" on public.deals for insert to anon with check (is_closed = false);

drop policy if exists "deals_close" on public.deals;
create policy "deals_close" on public.deals for update to anon using (true) with check (is_closed = true);

-- 사진 버킷: 공개 읽기, JPEG 5MB 이하만 업로드
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('deal-images', 'deal-images', true, 5242880, array['image/jpeg'])
on conflict (id) do update
  set public = true,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "deal_images_insert" on storage.objects;
create policy "deal_images_insert" on storage.objects for insert to anon with check (bucket_id = 'deal-images');
