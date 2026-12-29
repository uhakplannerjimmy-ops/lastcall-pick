"use client";

import { useState } from "react";
import { createPickupAndClose, type PickupRpcResult } from "@/lib/deals-api";
import { formatTime, type Deal } from "@/lib/deals";
import { getStoreLocation } from "@/lib/store-location";
import { StoreLocationCard } from "./store-location-card";

export function PickupModal({
  deal,
  onClose,
  onCompleted,
}: {
  deal: Deal;
  onClose: () => void;
  onCompleted: (result: PickupRpcResult & { qty: number; buyerPhone: string; etaText: string }) => void;
}) {
  const [phone, setPhone] = useState("");
  const [qty, setQty] = useState(1);
  const [etaText, setEtaText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [done, setDone] = useState<(PickupRpcResult & { qty: number; buyerPhone: string; etaText: string }) | null>(
    null,
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const digits = phone.replace(/\D/g, "");
    if (digits.length < 10 || digits.length > 11) {
      setErrorMsg("휴대폰 번호 10~11자리를 정확히 입력해 주세요.");
      return;
    }
    if (qty < 1 || qty > deal.quantity) {
      setErrorMsg(`신청 수량은 1개 이상 ${deal.quantity}개 이하로 입력해 주세요.`);
      return;
    }

    setSubmitting(true);
    try {
      const res = await createPickupAndClose({
        dealId: deal.id,
        buyerPhone: digits,
        qty,
        etaText,
      });
      const payload = { ...res, qty, buyerPhone: digits, etaText: etaText.trim() };
      setDone(payload);
      onCompleted(payload);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg.includes("SOLD_OUT_OR_CLOSED")) {
        setErrorMsg("방금 수량이 소진되어 마감되었습니다.");
      } else {
        setErrorMsg("픽업 신청 처리 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-h-full w-full max-w-md overflow-y-auto rounded-2xl bg-white p-5 shadow-xl">
        {done ? (
          <div className="space-y-4">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-brand">픽업 신청 완료</p>
              <h3 className="text-xl font-bold">{deal.title}</h3>
              <p className="text-sm text-muted">
                매장 방문 시 이 화면을 캡처해 보여주시거나 전화번호 뒷자리를 말씀해 주세요.
              </p>
            </div>

            <div className="space-y-2 rounded-xl border border-line bg-paper p-4 text-sm">
              <p>
                <span className="text-muted">가게 이름:</span> <strong>{deal.storeName}</strong>
              </p>
              <p>
                <span className="text-muted">픽업 시간:</span>{" "}
                <strong>
                  {formatTime(deal.pickupStart)}~{formatTime(deal.closesAt)}
                </strong>
              </p>
              <p>
                <span className="text-muted">신청 수량:</span> <strong>{done.qty}개</strong>
              </p>
              <p>
                <span className="text-muted">예약 번호:</span> <strong>{done.buyerPhone}</strong>
              </p>
              {done.etaText ? (
                <p>
                  <span className="text-muted">도착 예정:</span> <strong>{done.etaText}</strong>
                </p>
              ) : null}
              {(deal.sellerPhone || done.seller_phone) && (
                <p>
                  <span className="text-muted">사장님 연락처:</span>{" "}
                  <a href={`tel:${deal.sellerPhone || done.seller_phone}`} className="font-bold underline">
                    {deal.sellerPhone || done.seller_phone}
                  </a>
                </p>
              )}
            </div>

            <StoreLocationCard
              location={getStoreLocation({ ...deal, storeAddress: deal.storeAddress || done.store_address })}
            />

            <button
              type="button"
              onClick={onClose}
              className="w-full rounded-xl bg-brand py-3 text-sm font-bold text-white"
            >
              확인 완료
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs text-muted">{deal.storeName}</p>
                <h3 className="text-lg font-bold">{deal.title}</h3>
                <p className="text-xs text-muted">남은 수량 {deal.quantity}개</p>
              </div>
              <button type="button" onClick={onClose} className="px-2 py-1 text-sm text-muted">
                닫기
              </button>
            </div>

            <div className="space-y-3 text-sm">
              <label className="block space-y-1">
                <span className="font-medium">휴대폰 번호 (노쇼 방지용)</span>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="010-1234-5678"
                  className="w-full rounded-xl border border-line px-3 py-2.5"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-medium">신청 수량</span>
                <input
                  type="number"
                  min={1}
                  max={deal.quantity}
                  required
                  value={qty}
                  onChange={(e) => setQty(Number(e.target.value))}
                  className="w-full rounded-xl border border-line px-3 py-2.5"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-medium">도착 예정 시간 (선택)</span>
                <input
                  type="text"
                  value={etaText}
                  onChange={(e) => setEtaText(e.target.value)}
                  placeholder="예: 20분 뒤 도착"
                  className="w-full rounded-xl border border-line px-3 py-2.5"
                />
              </label>
            </div>

            {errorMsg && <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-600">{errorMsg}</p>}

            <button
              type="submit"
              disabled={submitting || deal.quantity <= 0}
              className="w-full rounded-xl bg-brand py-3 text-sm font-bold text-white disabled:opacity-50"
            >
              {submitting ? "신청 처리 중..." : "픽업 신청 확정"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
