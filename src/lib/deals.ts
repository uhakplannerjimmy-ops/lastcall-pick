import data from "@/data/deals.json";

export const CATEGORIES = ["카페", "베이커리", "반찬"] as const;
export const AREAS = ["계양구", "검단신도시"] as const;

export type Deal = {
  id: string;
  storeName: string;
  category: (typeof CATEGORIES)[number];
  area: (typeof AREAS)[number];
  title: string;
  description: string;
  originalPrice: number;
  salePrice: number;
  quantity: number;
  /** 매일 반복되는 한국시간 "HH:mm". 자정을 넘기는 영업시간은 지원하지 않는다. */
  pickupStart: string;
  closesAt: string;
  address: string;
  /** 지도 앱 검색어 */
  mapQuery: string;
  phone?: string;
};

export const deals = data as Deal[];

export function getDeal(id: string) {
  return deals.find((deal) => deal.id === id);
}

export const formatWon = (price: number) => `${price.toLocaleString("ko-KR")}원`;

export const discountRate = (deal: Pick<Deal, "originalPrice" | "salePrice">) =>
  Math.floor((1 - deal.salePrice / deal.originalPrice) * 100);

export const toMinutes = (time: string) => {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
};

/** 기기 시간대와 무관하게 한국시간 기준 0시부터 지난 분 */
const kstMinutes = (now: number) => Math.floor(now / 60_000 + 9 * 60) % (24 * 60);

export type DealStatus = {
  state: "upcoming" | "open" | "urgent" | "closed";
  label: string;
};

export function getStatus(deal: Deal, now: number): DealStatus {
  const current = kstMinutes(now);
  const left = toMinutes(deal.closesAt) - current;

  if (left <= 0) return { state: "closed", label: "오늘 마감" };
  if (current < toMinutes(deal.pickupStart)) {
    return { state: "upcoming", label: `${deal.pickupStart}부터 픽업` };
  }
  const hours = Math.floor(left / 60);
  const minutes = left % 60;
  const text = [hours && `${hours}시간`, minutes && `${minutes}분`].filter(Boolean).join(" ");
  return { state: left <= 60 ? "urgent" : "open", label: `마감까지 ${text}` };
}

/** 마감이 가까운 순. 오늘 이미 마감된 상품은 맨 아래로 보낸다. */
export function sortByClosing(list: Deal[], now: number) {
  const current = kstMinutes(now);
  const rank = (deal: Deal) => {
    const closing = toMinutes(deal.closesAt);
    return closing <= current ? closing + 24 * 60 : closing;
  };
  return [...list].sort((a, b) => rank(a) - rank(b));
}
