import { DealList } from "@/components/deal-list";
import { SponsorSlot } from "@/components/sponsor-slot";
import type { Deal } from "@/lib/deals";
import { fetchOpenDeals } from "@/lib/deals-api";

// 요청할 때마다 최신 목록과 남은 시간을 보여준다.
export const dynamic = "force-dynamic";

export default async function HomePage() {
  let deals: Deal[] | null = null;
  try {
    deals = await fetchOpenDeals();
  } catch (error) {
    console.error("마감 상품 조회 실패", error);
  }

  return (
    <div className="space-y-5">
      <SponsorSlot />
      <div>
        <h1 className="text-2xl font-bold">곧 마감하는 우리 동네 할인</h1>
        <p className="mt-1 text-sm text-muted">계양구·검단신도시 · 최신 등록순</p>
      </div>
      {deals ? (
        <DealList deals={deals} initialNow={Date.now()} />
      ) : (
        <p role="alert" className="py-12 text-center text-muted">
          상품을 불러오지 못했어요. 잠시 후 다시 열어주세요.
        </p>
      )}
    </div>
  );
}
