import type { StoreLocation } from "./store-location";
import { toCoords } from "./store-location";

type LatLng = object;
type GeocodeResult = { x: string; y: string };

type KakaoMaps = {
  load: (callback: () => void) => void;
  LatLng: new (lat: number, lng: number) => LatLng;
  Map: new (element: HTMLElement, options: { center: LatLng; level: number }) => object;
  Marker: new (options: { map: object; position: LatLng; title?: string }) => object;
  services: {
    Status: { OK: string };
    Geocoder: new () => {
      addressSearch: (address: string, callback: (results: GeocodeResult[], status: string) => void) => void;
    };
  };
};

export type PostcodeResult = {
  address: string;
  roadAddress: string;
  autoRoadAddress: string;
  jibunAddress: string;
};

type Kakao = {
  maps?: KakaoMaps;
  Postcode?: new (options: {
    oncomplete: (data: PostcodeResult) => void;
    width: string;
    height: string;
  }) => { embed: (element: HTMLElement) => void };
};

declare global {
  interface Window {
    kakao?: Kakao;
  }
}

const MAP_KEY = process.env.NEXT_PUBLIC_KAKAO_MAP_KEY;
export const hasMapKey = Boolean(MAP_KEY);

const TIMEOUT_MS = 8000;
const scripts = new Map<string, Promise<void>>();

function withTimeout<T>(promise: Promise<T>) {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("카카오 응답 시간 초과")), TIMEOUT_MS);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

function loadScript(src: string) {
  const cached = scripts.get(src);
  if (cached) return cached;
  const promise = new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      // 다음 시도에서 다시 받을 수 있게 비운다.
      scripts.delete(src);
      script.remove();
      reject(new Error("카카오 스크립트를 불러오지 못했습니다."));
    };
    document.head.append(script);
  });
  scripts.set(src, promise);
  return promise;
}

/** 우편번호 검색은 키가 필요 없다. */
export async function loadPostcode() {
  await withTimeout(loadScript("https://t1.kakaocdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js"));
  if (!window.kakao?.Postcode) throw new Error("주소 검색을 사용할 수 없습니다.");
  return window.kakao.Postcode;
}

export async function loadMaps(): Promise<KakaoMaps> {
  if (!MAP_KEY) throw new Error("NEXT_PUBLIC_KAKAO_MAP_KEY가 없습니다.");
  await withTimeout(
    loadScript(
      `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${encodeURIComponent(MAP_KEY)}&libraries=services&autoload=false`,
    ),
  );
  const maps = window.kakao?.maps;
  if (!maps) throw new Error("카카오 지도를 사용할 수 없습니다.");
  await withTimeout(new Promise<void>((resolve) => maps.load(resolve)));
  return maps;
}

/** 주소를 좌표로 바꾼다. 키가 없거나 실패하면 null이며, 주소만으로도 저장할 수 있다. */
export async function geocode(address: string): Promise<StoreLocation["coords"]> {
  if (!hasMapKey) return null;
  try {
    const maps = await loadMaps();
    return await withTimeout(
      new Promise<StoreLocation["coords"]>((resolve) => {
        new maps.services.Geocoder().addressSearch(address, (results, status) => {
          const first = status === maps.services.Status.OK ? results[0] : undefined;
          resolve(first ? toCoords(Number(first.y), Number(first.x)) : null);
        });
      }),
    );
  } catch (error) {
    console.error("좌표 변환 실패", error);
    return null;
  }
}
