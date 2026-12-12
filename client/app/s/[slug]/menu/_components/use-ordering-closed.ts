"use client";

import { useCurrentTime } from "@/hooks/use-current-time";
import { orderingClosed } from "@/lib/helpers/menu-order";
import { openStatusLabel } from "@/lib/helpers/opening-hours";
import type { OpenStatus } from "@/lib/types/business";

/**
 * Whether checkout is blocked by the storefront's hours, following the shared clock so a menu
 * left open flips at closing (or opening) time. `label` explains it ("Cerrado · abre mañana a las 9:00").
 */
export function useOrderingClosed(status: OpenStatus | null) {
  const now = useCurrentTime();
  const closed = orderingClosed(status, now);
  return { closed, label: closed ? (openStatusLabel(status, now)?.label ?? "Cerrado") : null };
}
