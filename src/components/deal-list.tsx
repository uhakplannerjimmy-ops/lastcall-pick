"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { formatTime, getStatus, type Deal } from "@/lib/deals";
import { fullAddress, getStoreLocation } from "@/lib/store-location";
import { useNow } from "@/lib/use-now";
import { Notice } from "./notice";
import { PickupModal } from "./pickup-modal";
import { Price } from "./price";
import { StatusBadge } from "./status-badge";

export function DealList({ deals, initialNow }: { deals: Deal[]; initialNow: number }) {
  const now = useNow(initialNow);
  const [items, setItems] = useState<Deal[]>(deals);
  const [query, setQuery] = useState("");
  const [selectedDeal, setSelectedDeal] = useState<Deal | null>(null);

  useEffect(() => {
    setItems(deals);
  }, [deals]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((deal) =>
      [deal.title, deal.storeName, deal.category, deal.storeAddress ?? ""]
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  }, [items, query]);

  // 마지막 상품이 품절돼도 신청 완료 화면은 닫힐 때까지 남긴다.
  if (items.length === 0 && !selectedDeal) {
    return <p className="py-12 text-center text-muted">지금 등록된 마감 상품이 없어요.</p>;
  }

  return (
    <>
      <div className="mb-4 space-y-2">
        <div className="relative">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="가게 이름, 상품명, 카테고리로 검색"
            className="w-full rounded-xl border border-line bg-white px-4 py-3 pr-16 text-sm outline-none focus:border-brand"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md px-2 py-1 text-xs font-medium text-muted active:bg-paper"
            >
              지우기
            </button>
          )}
        </div>
        {query.trim() && (
          <p className="px-1 text-xs text-muted">검색 결과 {filteredItems.length}건</p>
        )}
      </div>

      {filteredItems.length === 0 ? (
        <p className="rounded-xl border border-line bg-white py-12 text-center text-sm text-muted">
          {items.length === 0 ? "지금 등록된 마감 상품이 없어요." : `“${query.trim()}”에 해당하는 마감 상품이 없어요.`}
        </p>
      ) : (
        <ul className="space-y-4">
          {filteredItems.map((deal) => {
            const status = getStatus(deal, now);
            const address = fullAddress(getStoreLocation(deal));
            const canPickup = status.state !== "closed" && deal.quantity > 0;

            return (
              <li key={deal.id} className="overflow-hidden rounded-xl border border-line bg-white">
                <Link href={`/deals/${deal.id}`} className="block active:bg-paper">
                  {deal.imageUrl && (
                    <img
                      src={deal.imageUrl}
                      alt=""
                      loading="lazy"
                      className={`aspect-[4/3] w-full bg-line object-cover ${status.state === "closed" ? "opacity-60" : ""}`}
                    />
                  )}
                  <div className={`space-y-3 p-4 ${status.state === "closed" ? "opacity-60" : ""}`}>
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-sm text-muted">{deal.category}</p>
                      <StatusBadge status={status} />
                    </div>
                    <div>
                      <h2 className="text-lg font-bold leading-snug">{deal.title}</h2>
                      <p className="mt-1 text-sm">{deal.storeName}</p>
                      {address && <p className="mt-0.5 text-sm text-muted">{address}</p>}
                    </div>
                    <Price deal={deal} />
                    <p className="text-sm tabular-nums text-muted">
                      픽업 {formatTime(deal.pickupStart)}~{formatTime(deal.closesAt)} · 남은 수량 {deal.quantity}개
                    </p>
                  </div>
                  <Notice />
                </Link>

                <div className="border-t border-line px-4 py-3">
                  <button
                    type="button"
                    disabled={!canPickup}
                    onClick={() => setSelectedDeal(deal)}
                    className="w-full rounded-xl bg-brand py-2.5 text-sm font-bold text-white disabled:bg-line disabled:text-muted"
                  >
                    {canPickup ? "픽업 신청" : "마감됨"}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {selectedDeal && (
        <PickupModal
          deal={selectedDeal}
          onClose={() => setSelectedDeal(null)}
          onCompleted={(res) => {
            setItems((prev) =>
              prev
                .map((d) =>
                  d.id === selectedDeal.id
                    ? {
                        ...d,
                        quantity: res.remaining_qty,
                        isClosed: res.is_closed,
                      }
                    : d,
                )
                .filter((d) => !d.isClosed && d.quantity > 0),
            );
          }}
        />
      )}
    </>
  );
}
