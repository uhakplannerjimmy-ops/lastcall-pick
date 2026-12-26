import type { Deal } from "./deals";
import { supabase } from "./supabase";

const BUCKET = "deal-images";
const COLUMNS =
  "id, store_id, store_name, store_address, seller_phone, category, title, description, original_price, sale_price, quantity, pickup_start, closes_at, image_url, is_closed";
const TWO_DAYS_MS = 2 * 24 * 60 * 60 * 1000;

export type Store = {
  id: string;
  ownerId: string;
  name: string;
  address: string | null;
  phone: string | null;
  lat?: number | null;
  lng?: number | null;
};

type StoreRow = {
  id: string;
  owner_id: string;
  name: string;
  address: string | null;
  phone: string | null;
  lat?: number | null;
  lng?: number | null;
};

type StoreCoordRow = {
  id: string;
  lat: number | null;
  lng: number | null;
};

type Row = {
  id: string | number;
  store_id: string | null;
  store_name: string;
  store_address: string | null;
  seller_phone: string | null;
  category: string;
  title: string;
  description: string | null;
  original_price: number;
  sale_price: number;
  quantity: number;
  pickup_start: string;
  closes_at: string;
  image_url: string | null;
  is_closed: boolean;
};

const toStore = (row: StoreRow): Store => ({
  id: row.id,
  ownerId: row.owner_id,
  name: row.name,
  address: row.address,
  phone: row.phone,
  lat: row.lat ?? null,
  lng: row.lng ?? null,
});

const toDeal = (row: Row, coords?: { lat: number | null; lng: number | null }): Deal => ({
  id: String(row.id),
  storeName: row.store_name,
  storeAddress: row.store_address,
  storeLat: coords?.lat ?? null,
  storeLng: coords?.lng ?? null,
  sellerPhone: row.seller_phone,
  category: row.category,
  title: row.title,
  description: row.description ?? "",
  originalPrice: row.original_price,
  salePrice: row.sale_price,
  quantity: row.quantity,
  pickupStart: row.pickup_start,
  closesAt: row.closes_at,
  imageUrl: row.image_url,
  isClosed: row.is_closed,
});

function client() {
  if (!supabase) throw new Error("Supabase 환경변수가 설정되지 않았습니다.");
  return supabase;
}

async function attachStoreCoords(rows: Row[]): Promise<Deal[]> {
  const storeIds = Array.from(
    new Set(rows.map((r) => r.store_id).filter((id): id is string => Boolean(id)))
  );

  if (storeIds.length === 0) {
    return rows.map((r) => toDeal(r));
  }

  const { data, error } = await client()
    .from("stores")
    .select("id, lat, lng")
    .in("id", storeIds)
    .returns<StoreCoordRow[]>();

  if (error) {
    return rows.map((r) => toDeal(r));
  }

  const coordMap = new Map<string, { lat: number | null; lng: number | null }>();
  for (const s of data ?? []) {
    coordMap.set(s.id, { lat: s.lat, lng: s.lng });
  }

  return rows.map((r) => toDeal(r, r.store_id ? coordMap.get(r.store_id) : undefined));
}

function getKstTodayStartIso(): string {
  const kstOffsetMs = 9 * 60 * 60 * 1000;
  const kstNow = new Date(Date.now() + kstOffsetMs);
  const kstMidnightUtcMs = Date.UTC(
    kstNow.getUTCFullYear(),
    kstNow.getUTCMonth(),
    kstNow.getUTCDate(),
    0,
    0,
    0,
    0
  );
  return new Date(kstMidnightUtcMs - kstOffsetMs).toISOString();
}

function toTodayWithSameClock(isoStr: string, nowMs: number): string {
  const kstOffsetMs = 9 * 60 * 60 * 1000;
  const prevKst = new Date(Date.parse(isoStr) + kstOffsetMs);
  const todayKst = new Date(nowMs + kstOffsetMs);

  const mergedUtcMs = Date.UTC(
    todayKst.getUTCFullYear(),
    todayKst.getUTCMonth(),
    todayKst.getUTCDate(),
    prevKst.getUTCHours(),
    prevKst.getUTCMinutes(),
    0,
    0
  );
  return new Date(mergedUtcMs - kstOffsetMs).toISOString();
}

/** 사장님 화면: 로그인한 계정의 가게 정보 조회 */
export async function fetchMyStore(): Promise<Store | null> {
  const {
    data: { user },
    error: authError,
  } = await client().auth.getUser();
  if (authError) throw authError;
  if (!user) return null;

  const { data, error } = await client()
    .from("stores")
    .select("id, owner_id, name, address, phone, lat, lng")
    .eq("owner_id", user.id)
    .maybeSingle<StoreRow>();
  if (error) throw error;
  return data ? toStore(data) : null;
}

/** 사장님 화면: 최초 1회 본인 가게 등록 */
export async function createMyStore(input: {
  name: string;
  address?: string | null;
  phone?: string | null;
}): Promise<Store> {
  const {
    data: { user },
    error: authError,
  } = await client().auth.getUser();
  if (authError || !user) throw new Error("로그인이 필요합니다.");

  const { data, error } = await client()
    .from("stores")
    .insert({
      owner_id: user.id,
      name: input.name.trim(),
      address: input.address?.trim() || null,
      phone: input.phone?.trim() || null,
    })
    .select("id, owner_id, name, address, phone, lat, lng")
    .single<StoreRow>();
  if (error) throw error;
  return toStore(data);
}

/** 입주민 화면: 마감 처리되지 않은 오늘 등록 상품을 최신순으로 */
export async function fetchOpenDeals() {
  const { data, error } = await client()
    .from("deals")
    .select(COLUMNS)
    .eq("is_closed", false)
    .gt("quantity", 0)
    .gte("created_at", getKstTodayStartIso())
    .order("created_at", { ascending: false })
    .returns<Row[]>();
  if (error) throw error;
  return attachStoreCoords(data);
}

/** 사장님 화면: 본인 가게의 최근 2일(48시간) 이내 등록 상품만 */
export async function fetchRecentDeals(storeId?: string) {
  const twoDaysAgoIso = new Date(Date.now() - TWO_DAYS_MS).toISOString();

  let query = client()
    .from("deals")
    .select(COLUMNS)
    .gte("created_at", twoDaysAgoIso)
    .order("created_at", { ascending: false })
    .limit(50);

  if (storeId) {
    query = query.eq("store_id", storeId);
  }

  const { data, error } = await query.returns<Row[]>();
  if (error) throw error;
  return attachStoreCoords(data);
}

export async function fetchDeal(id: string) {
  const { data, error } = await client().from("deals").select(COLUMNS).eq("id", id).maybeSingle<Row>();
  if (error?.code === "22P02") return null;
  if (error) throw error;
  if (!data) return null;
  const [deal] = await attachStoreCoords([data]);
  return deal;
}

export async function createDeal(
  deal: Omit<Deal, "id" | "imageUrl" | "isClosed">,
  photo: Blob | null,
  storeId?: string
) {
  let imageUrl: string | null = null;
  if (photo) {
    const bucket = client().storage.from(BUCKET);
    const path = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}.jpg`;
    const { error } = await bucket.upload(path, photo, { contentType: "image/jpeg" });
    if (error) throw error;
    imageUrl = bucket.getPublicUrl(path).data.publicUrl;
  }

  const { error } = await client().from("deals").insert({
    store_id: storeId ?? null,
    store_name: deal.storeName,
    store_address: deal.storeAddress ?? null,
    seller_phone: deal.sellerPhone ?? null,
    category: deal.category,
    title: deal.title,
    description: deal.description,
    original_price: deal.originalPrice,
    sale_price: deal.salePrice,
    quantity: deal.quantity,
    pickup_start: deal.pickupStart,
    closes_at: deal.closesAt,
    image_url: imageUrl,
    is_closed: false,
  });
  if (error) throw error;
}

/** 사장님 화면: 기존 상품(사진 포함)을 오늘 같은 픽업/마감 시간대로 재등록 */
export async function repostDeal(deal: Deal, storeId: string) {
  const now = Date.now();
  const pickupStart = toTodayWithSameClock(deal.pickupStart, now);
  const closesAt = toTodayWithSameClock(deal.closesAt, now);

  if (Date.parse(closesAt) <= now) {
    throw new Error("오늘 기준 마감 시각이 이미 지났어요. 상단 폼에서 시간을 바꿔 새로 등록해 주세요.");
  }

  const { error } = await client().from("deals").insert({
    store_id: storeId,
    store_name: deal.storeName,
    store_address: deal.storeAddress ?? null,
    seller_phone: deal.sellerPhone ?? null,
    category: deal.category,
    title: deal.title,
    description: deal.description,
    original_price: deal.originalPrice,
    sale_price: deal.salePrice,
    quantity: deal.quantity,
    pickup_start: pickupStart,
    closes_at: closesAt,
    image_url: deal.imageUrl,
    is_closed: false,
  });
  if (error) throw error;
}

export async function closeDeal(id: string) {
  const { data, error } = await client().from("deals").update({ is_closed: true }).eq("id", id).select("id");
  if (error) throw error;
  if (data.length === 0) throw new Error("마감 처리된 상품이 없습니다.");
}

export type PickupRpcResult = {
  pickup_id: string;
  remaining_qty: number;
  is_closed: boolean;
  store_name: string | null;
  store_address: string | null;
  seller_phone: string | null;
};

export async function createPickupAndClose(input: {
  dealId: string;
  buyerPhone: string;
  qty: number;
  etaText?: string;
}): Promise<PickupRpcResult> {
  const { data, error } = await client().rpc("create_pickup_and_close", {
    p_deal_id: input.dealId,
    p_buyer_phone: input.buyerPhone,
    p_qty: input.qty,
    p_eta_text: input.etaText?.trim() ? input.etaText.trim() : null,
  });
  if (error) throw error;

  const row = Array.isArray(data) ? data[0] : data;
  if (!row) throw new Error("픽업 신청 결과를 확인할 수 없습니다.");
  return row as PickupRpcResult;
}

export type PickupRow = {
  id: string;
  deal_id: string;
  buyer_phone: string;
  qty: number;
  eta_text: string | null;
  created_at: string;
};

/** 사장님 화면: 특정 상품의 픽업 신청 내역 */
export async function fetchPickupsByDeal(dealId: string): Promise<PickupRow[]> {
  const { data, error } = await client()
    .from("pickups")
    .select("id, deal_id, buyer_phone, qty, eta_text, created_at")
    .eq("deal_id", dealId)
    .order("created_at", { ascending: false })
    .returns<PickupRow[]>();
  if (error) throw error;
  return data;
}
