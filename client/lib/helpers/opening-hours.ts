import type { OpenStatus } from "@/lib/types/business";
import type { DayOfWeek, OpeningPeriod, TimeRange } from "@/lib/types/storefront";
import { TIME_ZONE } from "@/lib/helpers/format";

/* Opening hours: formatting, the same overlap rule the backend applies, and the "open now" label.
   Times are "HH:mm" strings and days ISO weekdays (1 = lunes); every calendar date is Argentine. */

export const DAYS: { day: DayOfWeek; name: string; short: string }[] = [
  { day: 1, name: "Lunes", short: "Lun" },
  { day: 2, name: "Martes", short: "Mar" },
  { day: 3, name: "Miércoles", short: "Mié" },
  { day: 4, name: "Jueves", short: "Jue" },
  { day: 5, name: "Viernes", short: "Vie" },
  { day: 6, name: "Sábado", short: "Sáb" },
  { day: 7, name: "Domingo", short: "Dom" },
];

const MINUTES_PER_DAY = 24 * 60;
const MINUTES_PER_WEEK = 7 * MINUTES_PER_DAY;
/** How long before closing the label turns into "Cierra pronto". */
const CLOSING_SOON_MS = 30 * 60 * 1000;

export const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

function toMinutes(time: string): number {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

/** "09:00" → "9:00". */
function formatTime(time: string): string {
  const [hours, minutes] = time.split(":");
  return `${Number(hours)}:${minutes}`;
}

/** "9:00 a 13:00"; equal times are open around the clock. */
export function formatRange(range: TimeRange): string {
  if (range.opensAt === range.closesAt) return "24 horas";
  return `${formatTime(range.opensAt)} a ${formatTime(range.closesAt)}`;
}

/** Whether the interval ends on the next day (equal times are 24 hours, not overnight). */
export function runsPastMidnight(range: TimeRange): boolean {
  return toMinutes(range.closesAt) < toMinutes(range.opensAt);
}

export function formatRanges(ranges: TimeRange[]): string {
  return ranges.map(formatRange).join(" y ");
}

/** The intervals of each weekday, index 0 = lunes, each sorted by opening time. */
export function rangesByDay(hours: OpeningPeriod[]): TimeRange[][] {
  const days: TimeRange[][] = DAYS.map(() => []);
  for (const period of hours) {
    days[period.dayOfWeek - 1]?.push({ opensAt: period.opensAt, closesAt: period.closesAt });
  }
  for (const ranges of days) ranges.sort((a, b) => toMinutes(a.opensAt) - toMinutes(b.opensAt));
  return days;
}

/**
 * The week in short lines, consecutive days with the same hours grouped:
 * ["Lun a Vie: 9:00 a 13:00 y 16:00 a 20:30", "Sáb: 10:00 a 14:00"]. Closed days are left out.
 */
export function summarizeWeek(hours: OpeningPeriod[]): string[] {
  const days = rangesByDay(hours);
  const lines: string[] = [];
  let start = 0;
  while (start < days.length) {
    const text = formatRanges(days[start]);
    let end = start;
    while (end + 1 < days.length && formatRanges(days[end + 1]) === text) end++;
    if (text) {
      const label = start === end ? DAYS[start].short : `${DAYS[start].short} a ${DAYS[end].short}`;
      lines.push(`${label}: ${text}`);
    }
    start = end + 1;
  }
  return lines;
}

function spanOf(range: TimeRange, dayOffset: number): [number, number] {
  const opens = toMinutes(range.opensAt);
  const closes = toMinutes(range.closesAt);
  const duration = closes > opens ? closes - opens : closes - opens + MINUTES_PER_DAY;
  const start = dayOffset * MINUTES_PER_DAY + opens;
  return [start, start + duration];
}

/**
 * Mirrors the backend check (StorefrontService.applyHours): no two intervals of the week may
 * overlap, counting ones that run past midnight and Sunday night running into Monday.
 * Returns the message to show, or null. Back-to-back intervals are fine.
 */
export function weeklyOverlapError(hours: OpeningPeriod[]): string | null {
  const spans = hours.map((p) => spanOf(p, p.dayOfWeek - 1)).sort((a, b) => a[0] - b[0]);
  for (let i = 0; i < spans.length; i++) {
    const next = spans[(i + 1) % spans.length];
    const nextStart = next[0] + (i + 1 === spans.length ? MINUTES_PER_WEEK : 0);
    if (spans.length > 1 && spans[i][1] > nextStart) return "Los horarios no pueden superponerse, tampoco con un turno que termina pasada la medianoche.";
  }
  return null;
}

/** Mirrors StorefrontHoursService.checkNoOverlap: intervals within one date may not overlap. */
export function dayOverlapError(ranges: TimeRange[]): string | null {
  const spans = ranges.map((r) => spanOf(r, 0)).sort((a, b) => a[0] - b[0]);
  for (let i = 0; i + 1 < spans.length; i++) {
    if (spans[i][1] > spans[i + 1][0]) return "Los horarios de un mismo día no pueden superponerse.";
  }
  return null;
}

/* ---------- Argentine calendar ---------- */

const partsFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: TIME_ZONE,
  calendar: "gregory",
  numberingSystem: "latn",
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

/** The Argentine date ("YYYY-MM-DD") and time ("HH:mm") of a timestamp. */
export function argentinePartsOf(timestamp: number): { date: string; time: string } {
  const parts = Object.fromEntries(partsFormatter.formatToParts(timestamp).map(({ type, value }) => [type, value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

/** ISO weekday of a "YYYY-MM-DD" date. */
export function dayOfWeekOf(date: string): DayOfWeek {
  const day = new Date(`${date}T12:00:00Z`).getUTCDay();
  return (day === 0 ? 7 : day) as DayOfWeek;
}

function addDays(date: string, days: number): string {
  const next = new Date(`${date}T12:00:00Z`);
  next.setUTCDate(next.getUTCDate() + days);
  return next.toISOString().slice(0, 10);
}

const dayFormatter = new Intl.DateTimeFormat("es-AR", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" });

/** "YYYY-MM-DD" → "jue, 25 dic" (the date itself, with no time zone shift). */
export function formatCalendarDay(date: string): string {
  return dayFormatter.format(new Date(`${date}T12:00:00Z`));
}

/* ---------- "Abierto ahora" ---------- */

export type OpenLabelTone = "open" | "closing" | "closed";

/** Requires an explicit offset, so a timestamp is never read in the browser's own zone. */
function parseTimestamp(iso: string | null): number | null {
  if (!iso || !/T.*(?:Z|[+-]\d{2}:\d{2})$/.test(iso)) return null;
  const timestamp = Date.parse(iso);
  return Number.isNaN(timestamp) ? null : timestamp;
}

/** "16:00", "mañana a las 9:00" or "el lunes a las 9:00", relative to the Argentine date `today`. */
function when(timestamp: number, today: string): string {
  const { date, time } = argentinePartsOf(timestamp);
  // "a la 1:30", "a las 9:00".
  const at = `${time.startsWith("01:") ? "a la" : "a las"} ${formatTime(time)}`;
  if (date === today) return at;
  if (date === addDays(today, 1)) return `mañana ${at}`;
  return `el ${DAYS[dayOfWeekOf(date) - 1].name.toLowerCase()} ${at}`;
}

/**
 * The label for a storefront's status, or null when there is nothing to say (UNKNOWN). With
 * `now` null (server render, before the shared clock starts) it reads the backend's answer as is;
 * with a time, a status whose closing or opening time has passed flips without a refetch.
 */
export function openStatusLabel(status: OpenStatus | null | undefined, now: number | null): { tone: OpenLabelTone; label: string } | null {
  if (!status || status.state === "UNKNOWN") return null;
  const closesAt = parseTimestamp(status.closesAt);
  const nextOpensAt = parseTimestamp(status.nextOpensAt);
  const today = now === null ? (status.today?.date ?? null) : argentinePartsOf(now).date;

  let open = status.state === "OPEN";
  // A boundary that passed while the page stayed open: the state flips, but the next boundary is unknown.
  if (now !== null && open && closesAt !== null && now >= closesAt) return { tone: "closed", label: "Cerrado" };
  if (now !== null && !open && nextOpensAt !== null && now >= nextOpensAt) open = true;

  if (open) {
    if (status.state !== "OPEN" || closesAt === null || today === null) return { tone: "open", label: "Abierto ahora" };
    const soon = now !== null && closesAt - now <= CLOSING_SOON_MS;
    return { tone: soon ? "closing" : "open", label: `${soon ? "Cierra pronto" : "Abierto"} · cierra ${when(closesAt, today)}` };
  }
  const reason = status.today?.kind === "HOLIDAY_CLOSED" ? "Cerrado por feriado" : "Cerrado";
  if (nextOpensAt === null || today === null) return { tone: "closed", label: reason };
  return { tone: "closed", label: `${reason} · abre ${when(nextOpensAt, today)}` };
}
