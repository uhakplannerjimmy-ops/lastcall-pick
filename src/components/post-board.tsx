"use client";

import { useCallback, useEffect, useState } from "react";
import type { Deal } from "@/lib/deals";
import { fetchRecentDeals } from "@/lib/deals-api";
import { PostForm } from "./post-form";
import { PostedDeals } from "./posted-deals";

export function PostBoard() {
  const [deals, setDeals] = useState<Deal[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      setDeals(await fetchRecentDeals());
      setFailed(false);
    } catch (error) {
      console.error("등록 목록 조회 실패", error);
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-10">
      <PostForm onPosted={load} />
      <section>
        <h2 className="text-xl font-bold">등록된 상품</h2>
        {failed && (
          <div role="alert" className="mt-3 text-sm">
            <p className="text-urgent">목록을 불러오지 못했어요.</p>
            <button type="button" onClick={load} className="min-h-11 font-semibold text-brand underline">
              다시 불러오기
            </button>
          </div>
        )}
        {!deals && !failed && <p className="mt-3 text-sm text-muted">불러오는 중…</p>}
        {deals && <PostedDeals deals={deals} onClosed={load} />}
      </section>
    </div>
  );
}
