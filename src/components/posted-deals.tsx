"use client";

import { useEffect, useState } from "react";
import { formatTime, formatWon, getStatus, type Deal } from "@/lib/deals";
import {
  closeDeal,
  DealHasPickupsError,
  deleteDeal,
  fetchPickupsByDeal,
  hasPickups,
  repostDeal,
  type PickupRow,
  type Store,
} from "@/lib/deals-api";
import { useNow } from "@/lib/use-now";
import { PostForm } from "./post-form";

export function PostedDeals({
  deals,
  store,
  onClosed,
  onUpdated,
  onDeleted,
}: {
  deals: Deal[];
  store: Store;
  onClosed: () => Promise<void>;
  onUpdated: (deal: Deal) => void;
  onDeleted: (dealId: string) => void;
}) {
  const [closingId, setClosingId] = useState<string | null>(null);
  const [repostingId, setRepostingId] = useState<string | null>(null);
  const [openDealId, setOpenDealId] = useState<string | null>(null);
  const [pickupsByDeal, setPickupsByDeal] = useState<Record<string, PickupRow[]>>({});
  const [loadingDealId, setLoadingDealId] = useState<string | null>(null);
  const [error, setError] = useState("");
  // 수정 중 마감 시각이 지나 섹션이 바뀌면 입력이 사라지므로, 수정을 시작한 섹션을 기억한다.
  const [editing, setEditing] = useState<{ id: string; ended: boolean } | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [toast, setToast] = useState("");
  const now = useNow(Date.now());

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  function handleUpdated(deal: Deal) {
    onUpdated(deal);
    setEditing(null);
    setToast(
      deal.isClosed ? "수정했어요. 마감된 상품이라 재등록해야 손님에게 보여요." : "수정 내용을 저장했어요.",
    );
  }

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

  async function handleDelete(deal: Deal) {
    setError("");
    setToast("");
    setDeletingId(deal.id);
    try {
      if (await hasPickups(deal.id)) throw new DealHasPickupsError();
      if (!confirm("이 상품을 삭제할까요? 삭제 후에는 되돌릴 수 없습니다.")) return;
      await deleteDeal(deal.id, store);
      onDeleted(deal.id);
      setToast("상품을 삭제했어요.");
    } catch (cause) {
      if (cause instanceof DealHasPickupsError) {
        setToast("신청자가 있는 상품은 삭제할 수 없습니다. '마감 완료'를 이용해 주세요.");
      } else {
        console.error("상품 삭제 실패", cause);
        setToast("삭제하지 못했어요. 잠시 후 다시 눌러주세요.");
      }
    } finally {
      setDeletingId(null);
    }
  }

  async function handleRepost(deal: Deal) {
    if (
      !confirm(
        `'${deal.title}'을(를) 오늘 날짜로 재등록할까요?\n기존 사진과 가격, 시간(${formatTime(deal.pickupStart)}~${formatTime(deal.closesAt)})이 그대로 올라가요.`
      )
    ) {
      return;
    }
    setError("");
    setRepostingId(deal.id);
    try {
      await repostDeal(deal, store);
      await onClosed();
    } catch (cause) {
      console.error("재등록 실패", cause);
      setError(
        cause instanceof Error ? cause.message : "재등록하지 못했어요. 잠시 후 다시 눌러주세요."
      );
    } finally {
      setRepostingId(null);
    }
  }

  async function handleTogglePickups(dealId: string) {
    if (openDealId === dealId) {
      setOpenDealId(null);
      return;
    }
    setOpenDealId(dealId);
    if (pickupsByDeal[dealId]) return;

    setError("");
    setLoadingDealId(dealId);
    try {
      const rows = await fetchPickupsByDeal(dealId);
      setPickupsByDeal((prev) => ({ ...prev, [dealId]: rows }));
    } catch (cause) {
      console.error("신청자 목록 조회 실패", cause);
      setError("신청자 목록을 불러오지 못했어요. (RLS 정책 확인 필요)");
    } finally {
      setLoadingDealId(null);
    }
  }

  // 손님 화면과 같은 기준: 마감 처리, 수량 소진, 마감 시각 경과를 모두 마감으로 본다.
  const isEnded = (deal: Deal) =>
    editing?.id === deal.id ? editing.ended : getStatus(deal, now).state === "closed";
  const selling = deals.filter((deal) => !isEnded(deal));
  const closed = deals.filter(isEnded);

  const renderDeal = (deal: Deal, ended: boolean) => {
    const isEditing = editing?.id === deal.id;
    const isOpen = openDealId === deal.id;
    const rows = pickupsByDeal[deal.id] ?? [];

    return (
      <li
        key={deal.id}
        className={`rounded-xl border border-line p-3 ${ended ? "bg-line/60" : "bg-white shadow-sm"}`}
      >
        <div className={`flex items-center gap-3 ${ended ? "opacity-60" : ""}`}>
          {deal.imageUrl && (
            <img
              src={deal.imageUrl}
              alt=""
              loading="lazy"
              className={`size-16 shrink-0 rounded-lg bg-line object-cover ${ended ? "grayscale" : ""}`}
            />
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <p className="min-w-0 truncate text-xs text-muted">{deal.storeName}</p>
              <span
                className={`shrink-0 rounded-md px-2 py-0.5 text-xs font-semibold ${ended ? "bg-muted text-white" : "bg-brand text-white"}`}
              >
                {ended ? "마감됨" : "판매 중"}
              </span>
            </div>
            <p className="font-semibold leading-snug">{deal.title}</p>
            <p className="mt-0.5 text-xs tabular-nums text-muted">
              {formatWon(deal.salePrice)} · {deal.quantity}개 · {formatTime(deal.closesAt)} 마감
            </p>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-4 gap-1.5">
          <button
            type="button"
            aria-expanded={isEditing}
            onClick={() => {
              setToast("");
              setEditing(isEditing ? null : { id: deal.id, ended });
            }}
            className="min-h-9 rounded-lg border border-line bg-white px-1 text-xs font-semibold text-ink active:bg-paper"
          >
            {isEditing ? "수정 닫기" : "수정"}
          </button>
          <button
            type="button"
            onClick={() => handleTogglePickups(deal.id)}
            className="min-h-9 rounded-lg border border-line bg-white px-1 text-xs font-semibold text-ink active:bg-paper"
          >
            {isOpen ? "목록 닫기" : "신청자"}
          </button>
          {ended ? (
            <button
              type="button"
              disabled={repostingId !== null}
              onClick={() => handleRepost(deal)}
              className="min-h-9 rounded-lg border border-brand bg-brand-soft px-1 text-xs font-semibold text-brand active:bg-brand active:text-white disabled:opacity-50"
            >
              {repostingId === deal.id ? "등록 중…" : "재등록"}
            </button>
          ) : (
            <button
              type="button"
              disabled={closingId !== null}
              onClick={() => handleClose(deal)}
              className="min-h-9 rounded-lg border border-brand bg-white px-1 text-xs font-semibold text-brand active:bg-brand-soft disabled:opacity-50"
            >
              {closingId === deal.id ? "처리 중…" : "마감 완료"}
            </button>
          )}
          <button
            type="button"
            disabled={deletingId !== null}
            onClick={() => handleDelete(deal)}
            className="min-h-9 rounded-lg border border-line bg-white px-1 text-xs font-semibold text-urgent active:bg-paper disabled:opacity-50"
          >
            {deletingId === deal.id ? "처리 중…" : "삭제"}
          </button>
        </div>

        {ended && !deal.isClosed && (
          <button
            type="button"
            disabled={closingId !== null}
            onClick={() => handleClose(deal)}
            className="mt-1 min-h-9 text-xs text-muted underline disabled:opacity-50"
          >
            {closingId === deal.id ? "처리 중…" : "손님 화면에서 내리기"}
          </button>
        )}

        {isEditing && (
          <div className="mt-3 border-t border-line pt-4">
            <PostForm deal={deal} store={store} onUpdated={handleUpdated} onCancel={() => setEditing(null)} />
          </div>
        )}

        {isOpen && (
          <div className="mt-3 rounded-lg border border-line bg-paper p-3 text-xs">
            {loadingDealId === deal.id ? (
              <p className="text-muted">불러오는 중…</p>
            ) : rows.length === 0 ? (
              <p className="text-muted">아직 픽업 신청이 없어요.</p>
            ) : (
              <ul className="space-y-1.5">
                {rows.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-2">
                    <span className="font-medium tabular-nums">
                      {r.buyer_phone} · {r.qty}개
                      {r.eta_text ? ` (${r.eta_text})` : ""}
                    </span>
                    <span className="tabular-nums text-muted">{formatTime(r.created_at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </li>
    );
  };

  return (
    <>
      {error && (
        <p role="alert" className="mt-3 text-sm font-semibold text-urgent">
          {error}
        </p>
      )}
      {deals.length === 0 ? (
        <p className="mt-3 text-sm text-muted">최근 2일간 등록된 상품이 없어요.</p>
      ) : (
        <div className="mt-4 space-y-8">
          <section aria-labelledby="selling-deals">
            <h3 id="selling-deals" className="font-bold">
              판매 중 <span className="tabular-nums text-brand">{selling.length}</span>
            </h3>
            {selling.length === 0 ? (
              <p className="mt-2 text-sm text-muted">지금 판매 중인 상품이 없어요.</p>
            ) : (
              <ul className="mt-2 space-y-3">{selling.map((deal) => renderDeal(deal, false))}</ul>
            )}
          </section>
          {closed.length > 0 && (
            <section aria-labelledby="closed-deals">
              <h3 id="closed-deals" className="font-bold text-muted">
                마감됨 <span className="tabular-nums">{closed.length}</span>
              </h3>
              <ul className="mt-2 space-y-3">{closed.map((deal) => renderDeal(deal, true))}</ul>
            </section>
          )}
        </div>
      )}
      <div role="status" className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center px-4">
        {toast && (
          <p className="max-w-md rounded-xl bg-ink px-4 py-3 text-sm font-semibold text-white shadow-lg">{toast}</p>
        )}
      </div>
    </>
  );
}
