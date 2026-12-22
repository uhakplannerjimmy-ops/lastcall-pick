import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LiveStatus } from "@/components/live-status";
import { Notice } from "@/components/notice";
import { Price } from "@/components/price";
import { getDeal } from "@/lib/deals";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const deal = getDeal((await params).id);
  return deal ? { title: deal.title, description: `${deal.storeName} · ${deal.description}` } : {};
}

export default async function DealPage({ params }: Props) {
  const deal = getDeal((await params).id);
  if (!deal) notFound();

  const query = encodeURIComponent(deal.mapQuery);
  const rows = [
    ["픽업 시간", `${deal.pickupStart}~${deal.closesAt}`],
    ["준비 수량", `${deal.quantity}개`],
    ["위치", deal.address],
  ];

  return (
    <div>
      <Link href="/" className="inline-flex min-h-11 items-center text-sm text-muted">
        ← 목록으로
      </Link>
      <article className="overflow-hidden rounded-xl border border-line bg-white">
        <div className="space-y-5 p-4">
          <div className="flex items-start justify-between gap-3">
            <p className="text-sm text-muted">
              {deal.area} · {deal.category}
            </p>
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
              className="flex min-h-12 items-center justify-center rounded-lg bg-brand font-semibold text-white active:opacity-80"
            >
              네이버 지도에서 보기
            </a>
            <a
              href={`https://map.kakao.com/link/search/${query}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-12 items-center justify-center rounded-lg border border-line font-semibold active:bg-paper"
            >
              카카오맵에서 보기
            </a>
            {deal.phone && (
              <a
                href={`tel:${deal.phone}`}
                className="flex min-h-12 items-center justify-center rounded-lg border border-line font-semibold active:bg-paper"
              >
                매장에 전화하기
              </a>
            )}
          </div>
        </div>
        <Notice />
      </article>
    </div>
  );
}
