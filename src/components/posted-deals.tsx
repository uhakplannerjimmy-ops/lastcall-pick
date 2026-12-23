"use client";

import { useState } from "react";
import { formatTime, formatWon, type Deal } from "@/lib/deals";
import { closeDeal } from "@/lib/deals-api";

export function PostedDeals({ deals, onClosed }: { deals: Deal[]; onClosed: () => Promise<void> }) {
  const [closingId, setClosingId] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function handleClose(deal: Deal) {
    if (!confirm(`'${deal.title}'을(를) 마감할까요?\n입주민 화면에서 바로 내려가요.`)) return;
    setError("");
    setClosingId(deal.id);
    try {
      await closeDeal(deal.id);
      await onClosed();
    } catch (cause) {
      console.error("마감 처리 실패", cause);
      setError("마감 처리하지 못했어요. 잠시 후 다시 눌러주세요.");
    } finally {
      setClosingId(null);
    }
  }

  if (deals.length === 0) return <p className="mt-3 text-sm text-muted">아직 등록된 상품이 없어요.</p>;

  return (
    <>
      {error && (
        <p role="alert" className="mt-3 text-sm font-semibold text-urgent">
          {error}
        </p>
      )}
      <ul className="mt-3 divide-y divide-line rounded-xl border border-line bg-white">
        {deals.map((deal) => (
          <li key={deal.id} className="flex items-center gap-3 p-3">
            {deal.imageUrl && (
              <img src={deal.imageUrl} alt="" loading="lazy" className="size-16 shrink-0 rounded-lg bg-line object-cover" />
            )}
            <div className={`min-w-0 flex-1 ${deal.isClosed ? "opacity-60" : ""}`}>
              <p className="text-xs text-muted">{deal.storeName}</p>
              <p className="font-semibold leading-snug">{deal.title}</p>
              <p className="mt-0.5 text-xs tabular-nums text-muted">
                {formatWon(deal.salePrice)} · {deal.quantity}개 · {formatTime(deal.closesAt)} 마감
              </p>
            </div>
            {deal.isClosed ? (
              <span className="shrink-0 px-2 text-sm text-muted">마감됨</span>
            ) : (
              <button
                type="button"
                disabled={closingId !== null}
                onClick={() => handleClose(deal)}
                className="min-h-11 shrink-0 rounded-lg border border-brand px-3 text-sm font-semibold text-brand active:bg-brand-soft disabled:opacity-50"
              >
                {closingId === deal.id ? "처리 중…" : "마감 완료"}
              </button>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
