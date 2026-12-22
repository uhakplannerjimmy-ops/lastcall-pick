import type { DealStatus } from "@/lib/deals";

const styles: Record<DealStatus["state"], string> = {
  urgent: "bg-urgent text-white",
  open: "bg-brand text-white",
  upcoming: "bg-brand-soft text-brand",
  closed: "bg-line text-muted",
};

export function StatusBadge({ status }: { status: DealStatus }) {
  return (
    <span className={`shrink-0 rounded-md px-2 py-1 text-xs font-semibold tabular-nums ${styles[status.state]}`}>
      {status.label}
    </span>
  );
}
