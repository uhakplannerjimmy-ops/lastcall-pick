"use client";

import Link from "next/link";
import { formatTime, getStatus, type Deal } from "@/lib/deals";
import { useNow } from "@/lib/use-now";
import { Notice } from "./notice";
import { Price } from "./price";
import { StatusBadge } from "./status-badge";

export function DealList({ deals, initialNow }: { deals: Deal[]; initialNow: number }) {
  const now = useNow(initialNow);

  if (deals.length === 0) {
    return <p className="py-12 text-center text-muted">지금 등록된 마감 상품이 없어요.</p>;
  }

  return (
    <ul className="space-y-4">
      {deals.map((deal) => {
        const status = getStatus(deal, now);
        return (
          <li key={deal.id}>
            <Link
              href={`/deals/${deal.id}`}
              className="block overflow-hidden rounded-xl border border-line bg-white active:bg-paper"
            >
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
                </div>
                <Price deal={deal} />
                <p className="text-sm tabular-nums text-muted">
                  픽업 {formatTime(deal.pickupStart)}~{formatTime(deal.closesAt)} · 준비 수량 {deal.quantity}개
                </p>
              </div>
              <Notice />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
