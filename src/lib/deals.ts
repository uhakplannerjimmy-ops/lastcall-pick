export const CATEGORIES = ["베이커리", "스시", "정육", "과일", "반찬", "기타"] as const;

export type Deal = {
  id: string;
  storeName: string;
  storeAddress?: string | null;
  storeAddressDetail?: string | null;
  storeLat?: number | null;
  storeLng?: number | null;
  sellerPhone?: string | null;
  category: string;
  title: string;
  description: string;
  originalPrice: number;
  salePrice: number;
  quantity: number;
  /** 날짜를 포함한 ISO 시각 */
  pickupStart: string;
  closesAt: string;
  imageUrl: string | null;
  isClosed: boolean;
};

export const formatWon = (price: number) => `${price.toLocaleString("ko-KR")}원`;

export const discountRate = (deal: Pick<Deal, "originalPrice" | "salePrice">) =>
  Math.floor((1 - deal.salePrice / deal.originalPrice) * 100);

/** 기기 시간대와 무관한 한국시간 "YYYY-MM-DDTHH:mm" */
const toKst = (ms: number) => new Date(ms + 9 * 60 * 60_000).toISOString().slice(0, 16);

export const formatTime = (iso: string) => toKst(Date.parse(iso)).slice(11);

/** 오늘(한국시간) "HH:mm"을 ISO 시각으로 바꾼다. */
export const todayAt = (time: string, now: number) => `${toKst(now).slice(0, 10)}T${time}:00+09:00`;

export type DealStatus = {
  state: "upcoming" | "open" | "urgent" | "closed";
  label: string;
};

export function getStatus(deal: Deal, now: number): DealStatus {
  const remaining = Date.parse(deal.closesAt) - now;

  if (deal.isClosed || deal.quantity <= 0 || remaining <= 0) {
    return { state: "closed", label: "마감" };
  }
  if (now < Date.parse(deal.pickupStart)) {
    return { state: "upcoming", label: `${formatTime(deal.pickupStart)}부터 픽업` };
  }
  const left = Math.ceil(remaining / 60_000);
  const hours = Math.floor(left / 60);
  const minutes = left % 60;
  const text = [hours && `${hours}시간`, minutes && `${minutes}분`].filter(Boolean).join(" ");
  return { state: left <= 60 ? "urgent" : "open", label: `마감까지 ${text}` };
}
