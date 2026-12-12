import { Clock } from "lucide-react";
import { DAYS, dayOfWeekOf, formatRanges, rangesByDay } from "@/lib/helpers/opening-hours";
import { cn } from "@/lib/helpers/utils";
import type { OpenStatus } from "@/lib/types/business";
import type { OpeningPeriod } from "@/lib/types/storefront";

type Today = NonNullable<OpenStatus["today"]>;

/** Why today differs from the weekly table, or null on an ordinary day. */
function todayNote(today: Today): string | null {
  switch (today.kind) {
    case "HOLIDAY_CLOSED":
      return `Hoy es feriado${today.holidayName ? ` (${today.holidayName})` : ""}: el local está cerrado.`;
    case "HOLIDAY_OPEN":
      return `Hoy es feriado${today.holidayName ? ` (${today.holidayName})` : ""}, pero el local abre en su horario habitual.`;
    case "SPECIAL":
      return `Hoy abre con un horario especial: ${formatRanges(today.hours)}.`;
    case "CLOSED":
      return "Hoy el local está cerrado.";
    default:
      return null;
  }
}

/** "Horarios": the weekly schedule with today marked, and a note when today is a holiday or special. */
export function StorefrontHours({ hours, today }: { hours: OpeningPeriod[]; today: OpenStatus["today"] }) {
  if (hours.length === 0) return null;

  const days = rangesByDay(hours);
  const todayIndex = today ? dayOfWeekOf(today.date) - 1 : -1;
  const note = today ? todayNote(today) : null;

  return (
    <section aria-labelledby="storefront-hours-title" className="flex flex-col gap-3.5">
      <h2 id="storefront-hours-title" className="text-[22px] font-bold tracking-[-0.01em] text-foreground">
        Horarios
      </h2>

      {note && (
        <p className="flex items-start gap-2.5 rounded-[18px] bg-brand/15 px-4 py-3 text-[14px] leading-[1.5] text-foreground">
          <Clock size={18} className="mt-0.5 shrink-0 text-brand-ink" aria-hidden="true" />
          {note}
        </p>
      )}

      <dl className="flex flex-col rounded-[20px] border border-border bg-card p-2">
        {DAYS.map(({ name }, index) => {
          const isToday = index === todayIndex;
          return (
            <div
              key={name}
              className={cn("flex items-baseline justify-between gap-4 rounded-xl px-3 py-2.5 text-[15px]", isToday && "bg-foreground/5")}
            >
              <dt className={cn("shrink-0", isToday ? "font-bold text-foreground" : "text-foreground/80")}>
                {name}
                {isToday && <span className="ml-2 text-[11px] font-bold uppercase tracking-[0.08em] text-brand-ink">Hoy</span>}
              </dt>
              <dd className={cn("text-right", isToday ? "font-bold text-foreground" : "text-foreground/80", days[index].length === 0 && "text-foreground/60")}>
                {days[index].length === 0 ? "Cerrado" : formatRanges(days[index])}
              </dd>
            </div>
          );
        })}
      </dl>
    </section>
  );
}
