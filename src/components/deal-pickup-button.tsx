"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Deal } from "@/lib/deals";
import { PickupModal } from "./pickup-modal";

export function DealPickupButton({ deal }: { deal: Deal }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [remainingQty, setRemainingQty] = useState(deal.quantity);
  const [closed, setClosed] = useState(
    deal.isClosed || deal.quantity <= 0 || Date.parse(deal.closesAt) <= Date.now()
  );

  const currentDeal: Deal = {
    ...deal,
    quantity: remainingQty,
    isClosed: closed,
  };

  if (closed || remainingQty <= 0) {
    return (
      <button
        type="button"
        disabled
        className="flex min-h-12 w-full items-center justify-center rounded-lg bg-line font-semibold text-muted"
      >
        마감된 상품입니다
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex min-h-12 w-full items-center justify-center rounded-lg bg-brand font-semibold text-white active:opacity-80"
      >
        픽업 신청하기 ({remainingQty}개 남음)
      </button>

      {open && (
        <PickupModal
          deal={currentDeal}
          onClose={() => {
            setOpen(false);
            if (closed) {
              router.refresh();
            }
          }}
          onCompleted={(result) => {
            setRemainingQty(result.remaining_qty);
            if (result.is_closed || result.remaining_qty <= 0) {
              setClosed(true);
            }
            router.refresh();
          }}
        />
      )}
    </>
  );
}
