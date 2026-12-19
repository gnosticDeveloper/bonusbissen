"use client";

import { useCallback, useEffect, useId, useState, useTransition } from "react";
import { CalendarDays, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ErrorState } from "@/components/error-state";
import { Spinner } from "@/components/spinner";
import { useCurrentTime } from "@/hooks/use-current-time";
import { useToast } from "@/components/toast";
import { DEFAULT_RANGE, TimeRangeFields } from "@/components/time-range-fields";
import { deleteHourException, getHolidays, getHourExceptions, saveHourException } from "@/app/d/[slug]/(admin-only)/mi-negocio/actions";
import { argentinePartsOf, dayOverlapError, formatCalendarDay, formatRanges, TIME_PATTERN } from "@/lib/helpers/opening-hours";
import type { Holiday, HourException, TimeRange } from "@/lib/types/storefront";

const MAX_DAY_RANGES = 8;

type Row = { date: string; holiday: Holiday | null; exception: HourException | null };
type Load = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; rows: Row[] };

async function fetchRows(storefrontId: string): Promise<Load> {
  try {
    const [holidays, exceptions] = await Promise.all([getHolidays(), getHourExceptions(storefrontId)]);
    if (!holidays.ok) return { status: "error", message: holidays.error };
    if (!exceptions.ok) return { status: "error", message: exceptions.error };
    return { status: "ready", rows: mergeRows(holidays.data, exceptions.data) };
  } catch {
    return { status: "error", message: "Probá de nuevo en un rato." };
  }
}

/** "regular": the weekly hours. "closed": closed all day. "special": hours for that date only. */
type Choice = "regular" | "closed" | "special";

function mergeRows(holidays: Holiday[], exceptions: HourException[]): Row[] {
  const rows = new Map<string, Row>();
  for (const holiday of holidays) rows.set(holiday.date, { date: holiday.date, holiday, exception: null });
  for (const exception of exceptions) {
    const row = rows.get(exception.date);
    rows.set(exception.date, { date: exception.date, holiday: row?.holiday ?? null, exception });
  }
  return [...rows.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** What the storefront does on the row's date, after the default (closed on a holiday) and its override. */
function describe(row: Row): { text: string; open: boolean } {
  const { exception, holiday } = row;
  if (!exception) return holiday ? { text: "Cerrado por feriado", open: false } : { text: "Horario habitual", open: true };
  if (exception.closed) return { text: "Cerrado", open: false };
  if (exception.hours.length > 0) return { text: `Horario especial: ${formatRanges(exception.hours)}`, open: true };
  return { text: "Abre con su horario habitual", open: true };
}

/** The current choice; without an override that's "closed", the default of a holiday and the usual pick for a new date. */
function choiceOf(row: Row | null): Choice {
  if (!row?.exception) return "closed";
  if (row.exception.closed) return "closed";
  return row.exception.hours.length > 0 ? "special" : "regular";
}

/** Holidays (closed unless the storefront opens) and the storefront's own special dates. */
export function StorefrontSpecialDates({ storefrontId }: { storefrontId: string }) {
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const reload = useCallback(() => fetchRows(storefrontId), [storefrontId]);

  useEffect(() => {
    let active = true;
    reload().then((next) => active && setLoad(next));
    return () => {
      active = false;
    };
  }, [reload]);

  const retry = () => {
    setLoad({ status: "loading" });
    void reload().then(setLoad);
  };

  const saved = async () => {
    setEditing(null);
    setAdding(false);
    setLoad(await reload());
  };

  if (load.status === "loading") {
    return (
      <div role="status" className="flex min-h-40 items-center justify-center gap-2.5 text-sm text-foreground/80">
        <Spinner />
        <span>Cargando feriados y fechas…</span>
      </div>
    );
  }
  if (load.status === "error") {
    return <ErrorState icon={CalendarDays} title="No pudimos cargar los feriados y fechas" description={load.message || undefined} onRetry={retry} />;
  }

  const rowOf = (date: string) => load.rows.find((row) => row.date === date) ?? null;

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm leading-relaxed text-foreground/80">
        En los feriados nacionales la sucursal figura cerrada, salvo que elijas abrir. También podés cargar días puntuales: vacaciones, feriados locales o un
        horario distinto.
      </p>

      {adding ? (
        <DateEditor storefrontId={storefrontId} row={null} rowOf={rowOf} onSaved={saved} onCancel={() => setAdding(false)} />
      ) : (
        <Button
          variant="outline"
          size="sm"
          className="w-fit"
          onClick={() => {
            setEditing(null);
            setAdding(true);
          }}
        >
          <Plus /> Agregar fecha
        </Button>
      )}

      {load.rows.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border py-8 text-center text-sm text-foreground/80">No hay feriados ni fechas especiales próximas.</p>
      ) : (
        <ul className="flex flex-col gap-2" aria-label="Próximos feriados y fechas especiales">
          {load.rows.map((row) => {
            const state = describe(row);
            return (
              <li key={row.date} className="rounded-xl border border-border bg-background/60 p-3">
                {editing === row.date ? (
                  <DateEditor storefrontId={storefrontId} row={row} rowOf={rowOf} onSaved={saved} onCancel={() => setEditing(null)} />
                ) : (
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold">
                        <time dateTime={row.date} className="capitalize">
                          {formatCalendarDay(row.date)}
                        </time>
                        <span className="font-normal text-foreground/80"> · {row.holiday?.name ?? "Fecha especial"}</span>
                      </p>
                      <Badge tone={state.open ? "success" : "neutral"} className="mt-1 text-xs">
                        {state.text}
                      </Badge>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setAdding(false);
                        setEditing(row.date);
                      }}
                      aria-label={`Cambiar ${formatCalendarDay(row.date)}`}
                    >
                      Cambiar
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** Edits one date, or picks a new one when `row` is null. */
function DateEditor({
  storefrontId,
  row,
  rowOf,
  onSaved,
  onCancel,
}: {
  storefrontId: string;
  row: Row | null;
  rowOf: (date: string) => Row | null;
  onSaved: () => Promise<void>;
  onCancel: () => void;
}) {
  const notify = useToast();
  const id = useId();
  // The shared clock: null for the first render only, so "today" never comes from an impure call during render.
  const now = useCurrentTime();
  const today = now === null ? null : argentinePartsOf(now).date;
  const [date, setDate] = useState(row?.date ?? "");
  const [choice, setChoice] = useState<Choice>(() => choiceOf(row));
  const [ranges, setRanges] = useState<TimeRange[]>(() => (row?.exception?.hours.length ? row.exception.hours : [DEFAULT_RANGE]));
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  // A new date may already be listed (a holiday, or a date with an override).
  const existing = row ?? rowOf(date);
  const holiday = existing?.holiday ?? null;
  const options: { value: Choice; label: string }[] = holiday
    ? [
        { value: "closed", label: "Cerrado, como todo feriado" },
        { value: "regular", label: "Abrir con el horario habitual" },
        { value: "special", label: "Abrir con un horario especial" },
      ]
    : [
        { value: "closed", label: "Cerrado todo el día" },
        { value: "special", label: "Horario especial" },
        { value: "regular", label: "Horario habitual" },
      ];

  const save = () => {
    if (!date || (today !== null && date < today)) {
      setError("Elegí una fecha de hoy en adelante.");
      return;
    }
    if (choice === "special") {
      if (ranges.length === 0) return setError("Agregá al menos un horario.");
      if (ranges.some((r) => !TIME_PATTERN.test(r.opensAt) || !TIME_PATTERN.test(r.closesAt))) return setError("Completá todos los horarios.");
      const overlap = dayOverlapError(ranges);
      if (overlap) return setError(overlap);
    }
    // The default of the date needs no override: closed on a holiday, weekly hours otherwise.
    const isDefault = holiday ? choice === "closed" : choice === "regular";

    startTransition(async () => {
      const result = isDefault
        ? existing?.exception
          ? await deleteHourException(storefrontId, date)
          : ({ ok: true, data: undefined } as const)
        : await saveHourException(storefrontId, date, { closed: choice === "closed", hours: choice === "special" ? ranges : [] });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      notify("Fecha actualizada.", "success");
      await onSaved();
    });
  };

  return (
    <div className="flex flex-col gap-3">
      {row ? (
        <p className="text-sm font-semibold">
          <span className="capitalize">{formatCalendarDay(row.date)}</span>
          <span className="font-normal text-foreground/80"> · {row.holiday?.name ?? "Fecha especial"}</span>
        </p>
      ) : (
        <Field label="Fecha" htmlFor={`${id}-date`} hint={holiday ? `Es feriado: ${holiday.name}.` : undefined}>
          <Input
            id={`${id}-date`}
            type="date"
            min={today ?? undefined}
            value={date}
            onChange={(event) => {
              setError(null);
              setDate(event.target.value);
              const found = rowOf(event.target.value);
              setChoice(choiceOf(found));
              if (found?.exception?.hours.length) setRanges(found.exception.hours);
            }}
            className="w-fit"
            disabled={pending}
            required
          />
        </Field>
      )}

      <fieldset className="flex flex-col gap-2">
        <legend className="sr-only">Qué hace la sucursal ese día</legend>
        {options.map((option) => (
          <label key={option.value} className="flex cursor-pointer items-center gap-2 text-sm">
            <input
              type="radio"
              name={`${id}-choice`}
              value={option.value}
              checked={choice === option.value}
              onChange={() => {
                setError(null);
                setChoice(option.value);
              }}
              className="size-4 accent-primary"
              disabled={pending}
            />
            {option.label}
          </label>
        ))}
      </fieldset>

      {choice === "special" && (
        <TimeRangeFields
          ranges={ranges}
          onChange={(next) => {
            setError(null);
            setRanges(next);
          }}
          label={row ? formatCalendarDay(row.date) : "La fecha"}
          max={MAX_DAY_RANGES}
          disabled={pending}
        />
      )}

      {error && (
        <p role="alert" className="rounded-lg bg-red-500/20 px-3 py-2 text-sm text-foreground">
          {error}
        </p>
      )}

      <div className="flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={onCancel} disabled={pending}>
          Cancelar
        </Button>
        <Button size="sm" onClick={save} disabled={pending}>
          {pending ? "Guardando…" : "Guardar"}
        </Button>
      </div>
    </div>
  );
}
