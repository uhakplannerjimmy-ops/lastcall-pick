import type { Deal } from "./deals";

/** 카드·상세·지도·픽업 모달이 함께 쓰는 매장 위치 */
export type StoreLocation = {
  name: string;
  /** 도로명 주소. 예전 상품은 사장님이 직접 적은 문구일 수 있다. */
  address: string | null;
  detail: string | null;
  coords: { lat: number; lng: number } | null;
};

export function toCoords(lat?: number | null, lng?: number | null): StoreLocation["coords"] {
  if (typeof lat !== "number" || typeof lng !== "number") return null;
  // 국내 범위를 벗어난 값(0,0이나 위도·경도가 뒤바뀐 값)은 없는 것으로 본다.
  if (!(lat >= 33 && lat <= 39 && lng >= 124 && lng <= 132)) return null;
  return { lat, lng };
}

export const getStoreLocation = (deal: Deal): StoreLocation => ({
  name: deal.storeName,
  address: deal.storeAddress?.trim() || null,
  detail: deal.storeAddressDetail?.trim() || null,
  coords: toCoords(deal.storeLat, deal.storeLng),
});

export const fullAddress = (location: Pick<StoreLocation, "address" | "detail">) =>
  [location.address, location.detail].filter(Boolean).join(" ") || null;

/** "인천 서구 완정로 10"처럼 지도에서 찾을 수 있는 주소인지. "상가 1층" 같은 문구는 제외한다. */
const isSearchable = (address: string) => /[시군구]\s.*(로|길|동|리)\s*\d/.test(address);

export function getMapLinks(location: StoreLocation) {
  const { name, address, coords } = location;
  const query = encodeURIComponent(address && (coords || isSearchable(address)) ? address : name);
  // 카카오 링크는 쉼표로 값을 구분하므로 가게명의 쉼표를 뺀다.
  const label = encodeURIComponent(name.replaceAll(",", " "));
  return {
    naver: `https://map.naver.com/p/search/${query}`,
    kakao: coords
      ? `https://map.kakao.com/link/to/${label},${coords.lat},${coords.lng}`
      : `https://map.kakao.com/link/search/${query}`,
  };
}
