"use client";

import { KeyboardEvent, useId, useRef, useState, useTransition } from "react";
import { CalendarDays, Clock, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/toast";
import { TimeRangeFields, DEFAULT_RANGE } from "@/components/time-range-fields";
import { StorefrontSpecialDates } from "@/components/storefront-special-dates";
import { updateStorefrontHours } from "@/app/d/[slug]/(admin-only)/mi-negocio/actions";
import { DAYS, rangesByDay, TIME_PATTERN, weeklyOverlapError } from "@/lib/helpers/opening-hours";
import { cn } from "@/lib/helpers/utils";
import type { OpeningPeriod, Storefront, TimeRange } from "@/lib/types/storefront";

const MAX_WEEKLY_RANGES = 28;
const MAX_DAY_RANGES = 4;
const WEEKDAYS = [0, 1, 2, 3, 4];
const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];

type Tab = "week" | "dates";
const TABS: { id: Tab; label: string; icon: typeof Clock }[] = [
  { id: "week", label: "Horario semanal", icon: Clock },
  { id: "dates", label: "Feriados y fechas", icon: CalendarDays },
];

/**
 * The storefront's hours, apart from its other data: the weekly schedule, and holidays and
 * special dates. Both panels stay mounted, so switching tabs keeps unsaved edits.
 */
export function StorefrontHoursManager({ storefront, onDone }: { storefront: Storefront; onDone: () => void }) {
  // The card hides "Horarios" for online storefronts; this covers a stale list, since the backend refuses them anyway.
  if (storefront.online) return <OnlineNotice onDone={onDone} />;
  return <HoursTabs storefront={storefront} onDone={onDone} />;
}

function OnlineNotice({ onDone }: { onDone: () => void }) {
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm leading-relaxed text-foreground/80">Una sucursal online no tiene horarios de atención: tus clientes pueden pedir en cualquier momento.</p>
      <div className="flex justify-end">
        <Button variant="ghost" onClick={onDone}>
          Cerrar
        </Button>
      </div>
    </div>
  );
}

function HoursTabs({ storefront, onDone }: { storefront: Storefront; onDone: () => void }) {
  const [tab, setTab] = useState<Tab>("week");
  // The dates panel loads its data the first time it's shown.
  const [datesOpened, setDatesOpened] = useState(false);
  const baseId = useId();
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const select = (next: Tab) => {
    setTab(next);
    if (next === "dates") setDatesOpened(true);
  };

  // Arrow keys move between tabs (WAI-ARIA tabs pattern, automatic activation).
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const offset = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!offset) return;
    event.preventDefault();
    const next = (index + offset + TABS.length) % TABS.length;
    select(TABS[next].id);
    tabRefs.current[next]?.focus();
  };

  return (
    <div className="flex flex-col gap-4">
      <div role="tablist" aria-label="Horarios" className="grid grid-cols-2 gap-1 rounded-xl border border-border bg-background p-1">
        {TABS.map(({ id, label, icon: Icon }, index) => (
          <button
            key={id}
            ref={(node) => {
              tabRefs.current[index] = node;
            }}
            type="button"
            role="tab"
            id={`${baseId}-tab-${id}`}
            aria-selected={tab === id}
            aria-controls={`${baseId}-panel-${id}`}
            tabIndex={tab === id ? 0 : -1}
            onClick={() => select(id)}
            onKeyDown={(event) => onKeyDown(event, index)}
            className={cn(
              "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-foreground/70",
              tab === id ? "bg-primary text-primary-foreground" : "text-foreground/80 hover:bg-foreground/10 hover:text-foreground",
            )}
          >
            <Icon className="size-4" aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`${baseId}-panel-week`} aria-labelledby={`${baseId}-tab-week`} hidden={tab !== "week"}>
        <WeeklyHoursEditor storefront={storefront} onDone={onDone} />
      </div>
      <div role="tabpanel" id={`${baseId}-panel-dates`} aria-labelledby={`${baseId}-tab-dates`} hidden={tab !== "dates"}>
        {datesOpened && <StorefrontSpecialDates storefrontId={storefront.id} />}
      </div>
    </div>
  );
}

type DayState = { open: boolean; ranges: TimeRange[] };

function initialDays(storefront: Storefront): DayState[] {
  return rangesByDay(storefront.hours).map((ranges) => ({ open: ranges.length > 0, ranges }));
}

function toPeriods(days: DayState[]): OpeningPeriod[] {
  return days.flatMap((day, index) => (day.open ? day.ranges.map((range) => ({ dayOfWeek: DAYS[index].day, ...range })) : []));
}

function WeeklyHoursEditor({ storefront, onDone }: { storefront: Storefront; onDone: () => void }) {
  const notify = useToast();
  const [days, setDays] = useState<DayState[]>(() => initialDays(storefront));
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const idPrefix = useId();

  const setDay = (index: number, change: Partial<DayState>) => {
    setError(null);
    setDays((current) => current.map((day, i) => (i === index ? { ...day, ...change } : day)));
  };

  const toggle = (index: number, open: boolean) => {
    const day = days[index];
    // Opening a day with no shifts starts it with a default one.
    setDay(index, { open, ranges: open && day.ranges.length === 0 ? [DEFAULT_RANGE] : day.ranges });
  };

  const copyMonday = (targets: number[]) => {
    setError(null);
    setDays((current) => current.map((day, i) => (targets.includes(i) ? { open: current[0].open, ranges: current[0].ranges.map((r) => ({ ...r })) } : day)));
  };

  const validate = (periods: OpeningPeriod[]): string | null => {
    if (periods.some((p) => !TIME_PATTERN.test(p.opensAt) || !TIME_PATTERN.test(p.closesAt))) return "Completá todos los horarios.";
    if (periods.length > MAX_WEEKLY_RANGES) return `Podés cargar hasta ${MAX_WEEKLY_RANGES} turnos por semana.`;
    return weeklyOverlapError(periods);
  };

  const save = () => {
    const periods = toPeriods(days);
    const invalid = validate(periods);
    if (invalid) {
      setError(invalid);
      return;
    }
    startTransition(async () => {
      const result = await updateStorefrontHours(storefront.id, periods);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      notify("Horarios guardados.", "success");
      onDone();
    });
  };

  const openDays = days.filter((day) => day.open).length;

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm leading-relaxed text-foreground/80">
        Marcá los días que abrís y sus horarios. Si cortás al mediodía, agregá un segundo turno. Un horario que cierra antes de abrir (por ejemplo, de 20:00 a
        02:00) termina al día siguiente.
      </p>

      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={() => copyMonday(WEEKDAYS.slice(1))} disabled={pending}>
          Copiar el lunes a los días hábiles
        </Button>
        <Button variant="outline" size="sm" onClick={() => copyMonday(ALL_DAYS.slice(1))} disabled={pending}>
          Copiar el lunes a todos los días
        </Button>
      </div>

      <ul className="flex flex-col gap-2" aria-label="Días de la semana">
        {DAYS.map(({ name }, index) => {
          const day = days[index];
          const checkboxId = `${idPrefix}-day-${index}`;
          return (
            <li key={name} className="rounded-xl border border-border bg-background/60 p-3">
              <div className={cn("flex items-center justify-between gap-3", day.open && "mb-2")}>
                <label htmlFor={checkboxId} className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
                  <input
                    id={checkboxId}
                    type="checkbox"
                    checked={day.open}
                    onChange={(event) => toggle(index, event.target.checked)}
                    className="size-4 accent-primary"
                    disabled={pending}
                  />
                  {name}
                </label>
                {!day.open && <span className="text-xs text-foreground/80">Cerrado</span>}
              </div>
              {day.open && (
                <TimeRangeFields
                  ranges={day.ranges}
                  onChange={(ranges) => setDay(index, { ranges, open: ranges.length > 0 })}
                  label={name}
                  max={MAX_DAY_RANGES}
                  disabled={pending}
                />
              )}
            </li>
          );
        })}
      </ul>

      {openDays === 0 && (
        <p role="status" className="text-xs text-foreground/80">
          Sin días marcados, la sucursal figura sin horario y tus clientes no ven si está abierta.
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-lg bg-red-500/20 px-3 py-2 text-sm text-foreground">
          {error}
        </p>
      )}

      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onDone} disabled={pending}>
          Cancelar
        </Button>
        <Button onClick={save} disabled={pending} className="gap-1.5">
          <Save className="size-4" aria-hidden="true" /> {pending ? "Guardando…" : "Guardar horarios"}
        </Button>
      </div>
    </div>
  );
}
