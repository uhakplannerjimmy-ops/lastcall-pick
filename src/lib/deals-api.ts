import type { Deal } from "./deals";
import { supabase } from "./supabase";

const BUCKET = "deal-images";
const COLUMNS =
  "id, store_name, store_address, seller_phone, category, title, description, original_price, sale_price, quantity, pickup_start, closes_at, image_url, is_closed";

type Row = {
  id: string | number;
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

const toDeal = (row: Row): Deal => ({
  id: String(row.id),
  storeName: row.store_name,
  storeAddress: row.store_address,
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
  return data.map(toDeal);
}

/** 사장님 화면: 마감 처리된 것까지 최근 50개 */
export async function fetchRecentDeals() {
  const { data, error } = await client()
    .from("deals")
    .select(COLUMNS)
    .order("created_at", { ascending: false })
    .limit(50)
    .returns<Row[]>();
  if (error) throw error;
  return data.map(toDeal);
}

export async function fetchDeal(id: string) {
  const { data, error } = await client().from("deals").select(COLUMNS).eq("id", id).maybeSingle<Row>();
  if (error?.code === "22P02") return null;
  if (error) throw error;
  return data && toDeal(data);
}

export async function createDeal(deal: Omit<Deal, "id" | "imageUrl" | "isClosed">, photo: Blob | null) {
  let imageUrl: string | null = null;
  if (photo) {
    const bucket = client().storage.from(BUCKET);
    const path = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}.jpg`;
    const { error } = await bucket.upload(path, photo, { contentType: "image/jpeg" });
    if (error) throw error;
    imageUrl = bucket.getPublicUrl(path).data.publicUrl;
  }

  const { error } = await client().from("deals").insert({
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
