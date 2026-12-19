"use client";

import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { runsPastMidnight } from "@/lib/helpers/opening-hours";
import type { TimeRange } from "@/lib/types/storefront";

export const DEFAULT_RANGE: TimeRange = { opensAt: "09:00", closesAt: "18:00" };

/**
 * The opening intervals of one day: an "abre"/"cierra" pair per shift, with a note when a shift
 * ends after midnight or lasts 24 hours. `label` names the day for screen readers ("Lunes").
 */
export function TimeRangeFields({
  ranges,
  onChange,
  label,
  max,
  disabled,
}: {
  ranges: TimeRange[];
  onChange: (ranges: TimeRange[]) => void;
  label: string;
  max: number;
  disabled?: boolean;
}) {
  const update = (index: number, change: Partial<TimeRange>) => onChange(ranges.map((range, i) => (i === index ? { ...range, ...change } : range)));
  const remove = (index: number) => onChange(ranges.filter((_, i) => i !== index));
  const add = () => {
    // A new shift starts an hour after the last one ends, as a starting point.
    const last = ranges.at(-1);
    const start = last ? Math.min(Number(last.closesAt.slice(0, 2)) + 1, 23) : null;
    const pad = (hour: number) => `${String(hour).padStart(2, "0")}:00`;
    onChange([...ranges, start === null ? DEFAULT_RANGE : { opensAt: pad(start), closesAt: pad(Math.min(start + 4, 23)) }]);
  };

  return (
    <div className="flex flex-col gap-2">
      {ranges.map((range, index) => {
        const shift = ranges.length > 1 ? ` (turno ${index + 1})` : "";
        const note = range.opensAt === range.closesAt ? "Abierto las 24 horas" : runsPastMidnight(range) ? "Cierra al día siguiente" : null;
        return (
          <div key={index} className="flex flex-wrap items-center gap-2">
            <Input
              type="time"
              value={range.opensAt}
              onChange={(event) => update(index, { opensAt: event.target.value })}
              aria-label={`${label}: abre${shift}`}
              className="h-9 w-30"
              disabled={disabled}
              required
            />
            <span className="text-xs text-foreground/80" aria-hidden="true">
              a
            </span>
            <Input
              type="time"
              value={range.closesAt}
              onChange={(event) => update(index, { closesAt: event.target.value })}
              aria-label={`${label}: cierra${shift}`}
              className="h-9 w-30"
              disabled={disabled}
              required
            />
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => remove(index)}
              aria-label={`Quitar el horario ${formatShift(range)} de ${label}`}
              disabled={disabled}
            >
              <X />
            </Button>
            {note && <span className="text-xs text-foreground/80">{note}</span>}
          </div>
        );
      })}
      {ranges.length < max && (
        <Button variant="ghost" size="sm" className="w-fit" onClick={add} disabled={disabled}>
          <Plus /> {ranges.length === 0 ? "Agregar horario" : "Agregar turno"}
        </Button>
      )}
    </div>
  );
}

function formatShift(range: TimeRange): string {
  return `${range.opensAt || "--:--"} a ${range.closesAt || "--:--"}`;
}
