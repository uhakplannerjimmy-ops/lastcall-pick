"use client";

import { getStatus, type Deal } from "@/lib/deals";
import { useNow } from "@/lib/use-now";
import { StatusBadge } from "./status-badge";

export function LiveStatus({ deal, initialNow }: { deal: Deal; initialNow: number }) {
  return <StatusBadge status={getStatus(deal, useNow(initialNow))} />;
}
