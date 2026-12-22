import { DealList } from "@/components/deal-list";
import { SponsorSlot } from "@/components/sponsor-slot";
import { deals } from "@/lib/deals";

// 남은 시간을 요청 시각 기준으로 계산한다.
export const dynamic = "force-dynamic";

export default function HomePage() {
  return (
    <div className="space-y-5">
      <SponsorSlot />
      <div>
        <h1 className="text-2xl font-bold">곧 마감하는 우리 동네 할인</h1>
        <p className="mt-1 text-sm text-muted">계양구·검단신도시 · 마감 빠른 순</p>
      </div>
      <DealList deals={deals} initialNow={Date.now()} />
    </div>
  );
}
