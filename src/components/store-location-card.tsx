"use client";

import { useState } from "react";
import { fullAddress, getMapLinks, type StoreLocation } from "@/lib/store-location";
import { StoreMap } from "./store-map";

const linkClass =
  "flex min-h-11 items-center justify-center rounded-lg border border-line bg-white px-2 text-sm font-semibold active:bg-paper";

export function StoreLocationCard({ location }: { location: StoreLocation }) {
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");
  const address = fullAddress(location);
  const links = getMapLinks(location);

  async function handleCopy() {
    if (!address) return;
    try {
      await navigator.clipboard.writeText(address);
      setCopyState("copied");
    } catch {
      setCopyState("failed");
    }
  }

  return (
    <section aria-label="매장 위치" className="space-y-2">
      <StoreMap location={location} />
      <div className="flex items-start justify-between gap-3 text-sm">
        <p className="min-w-0 select-text">
          <span className="block text-muted">매장 위치</span>
          <span className="font-semibold">{address ?? "등록된 주소가 없어요. 지도에서 가게 이름으로 찾아주세요."}</span>
        </p>
        {address && (
          <button type="button" onClick={handleCopy} className="min-h-11 shrink-0 font-semibold text-brand underline">
            {copyState === "copied" ? "복사됨" : "주소 복사"}
          </button>
        )}
      </div>
      {copyState === "failed" && (
        <p role="alert" className="text-xs text-urgent">
          복사하지 못했어요. 주소를 길게 눌러 복사해주세요.
        </p>
      )}
      <div className="grid grid-cols-2 gap-2">
        <a href={links.naver} target="_blank" rel="noopener noreferrer" className={linkClass}>
          네이버지도에서 찾기
        </a>
        <a href={links.kakao} target="_blank" rel="noopener noreferrer" className={linkClass}>
          {location.coords ? "카카오맵 길찾기" : "카카오맵에서 찾기"}
        </a>
      </div>
    </section>
  );
}
