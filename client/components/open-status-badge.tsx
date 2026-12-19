"use client";

import { useCurrentTime } from "@/hooks/use-current-time";
import { openStatusLabel, type OpenLabelTone } from "@/lib/helpers/opening-hours";
import { cn } from "@/lib/helpers/utils";
import type { OpenStatus } from "@/lib/types/business";

const toneClasses: Record<OpenLabelTone, { chip: string; dot: string }> = {
  open: { chip: "bg-green-500/15", dot: "bg-green-500" },
  closing: { chip: "bg-amber-500/20", dot: "bg-amber-500" },
  closed: { chip: "bg-foreground/10", dot: "bg-foreground/50" },
};

/**
 * "Abierto · cierra a las 20:00" / "Cerrado · abre mañana a las 9:00". Renders the backend's
 * answer first (so server and browser agree), then follows the shared clock: when the closing or
 * opening time passes while the page stays open, the label flips without a refetch. Nothing is
 * shown for a storefront without a schedule.
 */
export function OpenStatusBadge({ status, size = "sm", className }: { status: OpenStatus | null | undefined; size?: "sm" | "md"; className?: string }) {
  const now = useCurrentTime();
  const label = openStatusLabel(status, now);
  if (!label) return null;
  const tone = toneClasses[label.tone];

  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center gap-1.5 rounded-full font-semibold text-foreground",
        size === "sm" ? "h-6 px-2.5 text-[11px]" : "h-8 px-3 text-[13px]",
        tone.chip,
        className,
      )}
    >
      <span aria-hidden="true" className={cn("size-1.5 shrink-0 rounded-full", tone.dot)} />
      <span className="truncate">{label.label}</span>
    </span>
  );
}
