"use client";

import { useEffect, useRef, useState } from "react";
import { hasMapKey, loadMaps } from "@/lib/kakao";
import type { StoreLocation } from "@/lib/store-location";

/** 좌표와 지도 키가 모두 있을 때만 핀 지도를 보여준다. */
export function StoreMap({ location }: { location: StoreLocation }) {
  const ref = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const { name, coords } = location;
  const lat = coords?.lat;
  const lng = coords?.lng;

  useEffect(() => {
    if (!hasMapKey || lat === undefined || lng === undefined) return;
    let active = true;
    loadMaps()
      .then((maps) => {
        if (!active || !ref.current) return;
        ref.current.replaceChildren();
        const position = new maps.LatLng(lat, lng);
        const map = new maps.Map(ref.current, { center: position, level: 3 });
        new maps.Marker({ map, position, title: name });
      })
      .catch((error) => {
        console.error("지도 표시 실패", error);
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [lat, lng, name]);

  if (!hasMapKey || !coords || failed) return null;
  return (
    <div
      ref={ref}
      role="img"
      aria-label={`${name} 위치 지도`}
      className="isolate h-44 w-full overflow-hidden rounded-lg bg-line"
    />
  );
}
