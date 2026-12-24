import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { LiveStatus } from "@/components/live-status";
import { Notice } from "@/components/notice";
import { Price } from "@/components/price";
import { formatTime } from "@/lib/deals";
import { fetchDeal } from "@/lib/deals-api";

export const dynamic = "force-dynamic";

// 메타데이터와 본문이 한 요청에서 같은 조회를 공유한다.
const getDeal = cache(fetchDeal);

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const deal = await getDeal((await params).id);
  return deal ? { title: deal.title, description: `${deal.storeName} · ${deal.description}` } : {};
}

export default async function DealPage({ params }: Props) {
  const deal = await getDeal((await params).id);
  if (!deal) notFound();

  const query = encodeURIComponent(deal.storeName);
  const rows = [
    ["픽업 시간", `${formatTime(deal.pickupStart)}~${formatTime(deal.closesAt)}`],
    ["준비 수량", `${deal.quantity}개`],
  ];

  const isClosed = deal.isClosed || deal.quantity <= 0 || Date.parse(deal.closesAt) <= Date.now();

  return (
    <div>
      <Link href="/" className="inline-flex min-h-11 items-center text-sm text-muted">
        ← 목록으로
      </Link>
      <article className="overflow-hidden rounded-xl border border-line bg-white">
        {deal.imageUrl && (
          <img src={deal.imageUrl} alt={deal.title} className="aspect-[4/3] w-full bg-line object-cover" />
        )}
        <div className="space-y-5 p-4">
          <div className="flex items-start justify-between gap-3">
            <p className="text-sm text-muted">{deal.category}</p>
            <LiveStatus deal={deal} initialNow={Date.now()} />
          </div>
          <div>
            <h1 className="text-2xl font-bold leading-snug">{deal.title}</h1>
            <p className="mt-1">{deal.storeName}</p>
          </div>
          <Price deal={deal} />
          <p className="leading-relaxed">{deal.description}</p>
          <dl className="space-y-2 border-t border-line pt-4 text-sm">
            {rows.map(([label, value]) => (
              <div key={label} className="flex gap-4">
                <dt className="w-16 shrink-0 text-muted">{label}</dt>
                <dd className="tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
          <div className="space-y-2">
            <a
              href={`https://map.naver.com/p/search/${query}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-12 items-center justify-center rounded-lg border border-line font-semibold active:bg-paper"
            >
              네이버 지도에서 보기
            </a>
            {isClosed ? (
              <button
                type="button"
                disabled
                className="flex min-h-12 w-full items-center justify-center rounded-lg bg-line font-semibold text-muted"
              >
                마감된 상품입니다
              </button>
            ) : (
              <Link
                href={`/?pickup=${deal.id}`}
                className="flex min-h-12 items-center justify-center rounded-lg bg-brand font-semibold text-white active:opacity-80"
              >
                픽업 신청하기
              </Link>
            )}
          </div>
        </div>
        <Notice />
      </article>
    </div>
  );
}
