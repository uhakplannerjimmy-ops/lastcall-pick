import type { Deal } from "./deals";
import { fullAddress } from "./store-location";
import { supabase } from "./supabase";

const BUCKET = "deal-images";
const COLUMNS =
  "id, store_id, store_name, store_address, seller_phone, category, title, description, original_price, sale_price, quantity, pickup_start, closes_at, image_url, is_closed";
const LOCATION_COLUMNS = "store_address_detail, store_lat, store_lng";
const STORE_COLUMNS = "id, owner_id, name, address, phone, lat, lng";
const TWO_DAYS_MS = 2 * 24 * 60 * 60 * 1000;

export type Store = {
  id: string;
  ownerId: string;
  name: string;
  address: string | null;
  addressDetail: string | null;
  phone: string | null;
  lat?: number | null;
  lng?: number | null;
};

type StoreRow = {
  id: string;
  owner_id: string;
  name: string;
  address: string | null;
  address_detail?: string | null;
  phone: string | null;
  lat?: number | null;
  lng?: number | null;
};

type Row = {
  id: string | number;
  store_id: string | null;
  store_name: string;
  store_address: string | null;
  store_address_detail?: string | null;
  store_lat?: number | null;
  store_lng?: number | null;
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
  addressDetail: row.address_detail ?? null,
  phone: row.phone,
  lat: row.lat ?? null,
  lng: row.lng ?? null,
});

const toDeal = (row: Row): Deal => ({
  id: String(row.id),
  storeName: row.store_name,
  storeAddress: row.store_address,
  storeAddressDetail: row.store_address_detail ?? null,
  storeLat: row.store_lat ?? null,
  storeLng: row.store_lng ?? null,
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

/**
 * supabase/store-location.sql을 아직 실행하지 않은 DB에서도 동작하도록,
 * 위치 컬럼이 없다는 오류일 때만 기존 컬럼으로 한 번 더 요청한다.
 */
async function withLocationColumns<T extends { error: { code?: string } | null }>(
  request: (hasLocation: boolean) => PromiseLike<T>,
): Promise<T> {
  const result = await request(true);
  const missing = result.error?.code === "42703" || result.error?.code === "PGRST204";
  return missing ? request(false) : result;
}

const dealColumns = (hasLocation: boolean) => (hasLocation ? `${COLUMNS}, ${LOCATION_COLUMNS}` : COLUMNS);
const storeColumns = (hasLocation: boolean) => (hasLocation ? `${STORE_COLUMNS}, address_detail` : STORE_COLUMNS);

/** 상품에 저장할 매장 정보. 항상 가게 정보에서만 만든다. */
const storeSnapshot = (store: Store, hasLocation: boolean) => ({
  store_id: store.id,
  store_name: store.name,
  seller_phone: store.phone,
  ...(hasLocation
    ? {
        store_address: store.address,
        store_address_detail: store.addressDetail,
        store_lat: store.lat ?? null,
        store_lng: store.lng ?? null,
      }
    : { store_address: fullAddress({ address: store.address, detail: store.addressDetail }) }),
});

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

  const { data, error } = await withLocationColumns((hasLocation) =>
    client().from("stores").select(storeColumns(hasLocation)).eq("owner_id", user.id).maybeSingle<StoreRow>(),
  );
  if (error) throw error;
  return data ? toStore(data) : null;
}

export type StoreInput = {
  name: string;
  address: string;
  addressDetail: string;
  phone: string;
  lat: number | null;
  lng: number | null;
};

/** 사장님 화면: 본인 가게 등록(storeId 없음) 또는 수정 */
export async function saveMyStore(input: StoreInput, storeId?: string): Promise<Store> {
  const {
    data: { user },
    error: authError,
  } = await client().auth.getUser();
  if (authError || !user) throw new Error("로그인이 필요합니다.");

  const address = input.address.trim() || null;
  const detail = input.addressDetail.trim() || null;
  const { data, error } = await withLocationColumns((hasLocation) => {
    const values = {
      name: input.name.trim(),
      phone: input.phone.trim() || null,
      lat: input.lat,
      lng: input.lng,
      ...(hasLocation ? { address, address_detail: detail } : { address: fullAddress({ address, detail }) }),
    };
    const stores = client().from("stores");
    const query = storeId
      ? stores.update(values).eq("id", storeId).eq("owner_id", user.id)
      : stores.insert({ ...values, owner_id: user.id });
    return query.select(storeColumns(hasLocation)).single<StoreRow>();
  });
  if (error) throw error;
  return toStore(data);
}

/** 입주민 화면: 마감 처리되지 않은 오늘 등록 상품을 최신순으로 */
export async function fetchOpenDeals() {
  const { data, error } = await withLocationColumns((hasLocation) =>
    client()
      .from("deals")
      .select(dealColumns(hasLocation))
      .eq("is_closed", false)
      .gt("quantity", 0)
      .gte("created_at", getKstTodayStartIso())
      .order("created_at", { ascending: false })
      .returns<Row[]>(),
  );
  if (error) throw error;
  return data.map(toDeal);
}

/** 사장님 화면: 본인 가게의 최근 2일(48시간) 이내 등록 상품만 */
export async function fetchRecentDeals(storeId: string) {
  const twoDaysAgoIso = new Date(Date.now() - TWO_DAYS_MS).toISOString();
  const { data, error } = await withLocationColumns((hasLocation) =>
    client()
      .from("deals")
      .select(dealColumns(hasLocation))
      .eq("store_id", storeId)
      .gte("created_at", twoDaysAgoIso)
      .order("created_at", { ascending: false })
      .limit(50)
      .returns<Row[]>(),
  );
  if (error) throw error;
  return data.map(toDeal);
}

export async function fetchDeal(id: string) {
  const { data, error } = await withLocationColumns((hasLocation) =>
    client().from("deals").select(dealColumns(hasLocation)).eq("id", id).maybeSingle<Row>(),
  );
  if (error?.code === "22P02") return null;
  if (error) throw error;
  return data ? toDeal(data) : null;
}

export type DealInput = Pick<
  Deal,
  "category" | "title" | "description" | "originalPrice" | "salePrice" | "quantity" | "pickupStart" | "closesAt"
>;

async function insertDeal(deal: DealInput, imageUrl: string | null, store: Store) {
  const { error } = await withLocationColumns((hasLocation) =>
    client()
      .from("deals")
      .insert({
        ...storeSnapshot(store, hasLocation),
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
      }),
  );
  if (error) throw error;
}

async function uploadPhoto(photo: Blob) {
  const bucket = client().storage.from(BUCKET);
  const path = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}.jpg`;
  const { error } = await bucket.upload(path, photo, { contentType: "image/jpeg" });
  if (error) throw error;
  return bucket.getPublicUrl(path).data.publicUrl;
}

export async function createDeal(deal: DealInput, photo: Blob | null, store: Store) {
  const imageUrl = photo ? await uploadPhoto(photo) : null;
  await insertDeal(deal, imageUrl, store);
}

/** 사장님 화면: 기존 상품(사진 포함)을 오늘 같은 픽업/마감 시간대로 재등록. 매장 정보는 현재 가게 정보를 쓴다. */
export async function repostDeal(deal: Deal, store: Store) {
  const now = Date.now();
  const pickupStart = toTodayWithSameClock(deal.pickupStart, now);
  const closesAt = toTodayWithSameClock(deal.closesAt, now);

  if (Date.parse(closesAt) <= now) {
    throw new Error("오늘 기준 마감 시각이 이미 지났어요. 상단 폼에서 시간을 바꿔 새로 등록해 주세요.");
  }

  await insertDeal({ ...deal, pickupStart, closesAt }, deal.imageUrl, store);
}

/** 수정하는 동안 픽업 신청이 들어와 남은 수량이 달라졌을 때 */
export class QuantityChangedError extends Error {
  constructor(readonly quantity: number) {
    super("남은 수량이 바뀌었습니다.");
  }
}

/**
 * 사장님 화면: 본인 가게 상품 수정. 새 사진이 없으면 기존 사진을 유지한다.
 * 수량은 픽업 신청으로 줄어드는 값이라, 직접 바꿨을 때만 baseQuantity에서 변하지 않았는지 확인하고 저장한다.
 */
export async function updateDeal(
  id: string,
  input: DealInput,
  photo: Blob | null,
  store: Store,
  baseQuantity: number,
): Promise<Deal> {
  const quantityEdited = input.quantity !== baseQuantity;
  const imageUrl = photo ? await uploadPhoto(photo) : null;

  const { data, error } = await withLocationColumns((hasLocation) => {
    const query = client()
      .from("deals")
      .update({
        category: input.category,
        title: input.title,
        description: input.description,
        original_price: input.originalPrice,
        sale_price: input.salePrice,
        pickup_start: input.pickupStart,
        closes_at: input.closesAt,
        ...(quantityEdited && { quantity: input.quantity }),
        ...(imageUrl && { image_url: imageUrl }),
      })
      .eq("id", id)
      .eq("store_id", store.id);
    return (quantityEdited ? query.eq("quantity", baseQuantity) : query)
      .select(dealColumns(hasLocation))
      .maybeSingle<Row>();
  });
  if (error) throw error;
  if (data) return toDeal(data);

  const current = await fetchDeal(id);
  if (quantityEdited && current && current.quantity !== baseQuantity) {
    throw new QuantityChangedError(current.quantity);
  }
  throw new Error("수정된 상품이 없습니다. 본인 가게 상품인지와 deals UPDATE 정책을 확인하세요.");
}

export async function closeDeal(id: string) {
  const { data, error } = await client().from("deals").update({ is_closed: true }).eq("id", id).select("id");
  if (error) throw error;
  if (data.length === 0) throw new Error("마감 처리된 상품이 없습니다.");
}

/** 픽업 신청이 있어 삭제할 수 없을 때 */
export class DealHasPickupsError extends Error {}

export async function hasPickups(dealId: string): Promise<boolean> {
  const { count, error } = await client()
    .from("pickups")
    .select("id", { count: "exact", head: true })
    .eq("deal_id", dealId);
  if (error) throw error;
  if (count === null) throw new Error("픽업 신청 수를 확인하지 못했습니다.");
  return count > 0;
}

/**
 * 사장님 화면: 신청자가 없는 본인 가게 상품 삭제.
 * 확인창이 떠 있는 동안 신청이 들어올 수 있어 직전에 다시 확인하고, 동시 신청은 DB 트리거가 막는다.
 * 재등록한 상품과 사진 파일을 함께 쓸 수 있으므로 사진은 지우지 않는다.
 */
export async function deleteDeal(id: string, store: Store) {
  if (await hasPickups(id)) throw new DealHasPickupsError();
  const { data, error } = await client().from("deals").delete().eq("id", id).eq("store_id", store.id).select("id");
  // 23503: pickups 외래키가 삭제를 막은 경우
  if (error?.message.includes("DEAL_HAS_PICKUPS") || error?.code === "23503") throw new DealHasPickupsError();
  if (error) throw error;
  if (data.length === 0) throw new Error("삭제된 상품이 없습니다. deals DELETE 정책을 확인하세요.");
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
