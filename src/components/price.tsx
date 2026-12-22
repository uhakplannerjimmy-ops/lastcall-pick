import { discountRate, formatWon, type Deal } from "@/lib/deals";

export function Price({ deal }: { deal: Deal }) {
  return (
    <p className="flex flex-wrap items-baseline gap-x-2 tabular-nums">
      <span className="text-xl font-bold text-urgent">{discountRate(deal)}%</span>
      <span className="text-xl font-bold">{formatWon(deal.salePrice)}</span>
      <s className="text-sm text-muted">
        <span className="sr-only">정가 </span>
        {formatWon(deal.originalPrice)}
      </s>
    </p>
  );
}
