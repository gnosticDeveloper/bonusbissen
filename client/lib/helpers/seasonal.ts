import { TIME_ZONE } from "./format";

// Month and day as an Argentine calendar shows them, whatever time zone the server runs in.
const monthDayFormatter = new Intl.DateTimeFormat("en-US", { timeZone: TIME_ZONE, month: "numeric", day: "numeric" });

/** Christmas decorations run from December 8 (Inmaculada Concepción) to January 6 (Reyes), both days included, Argentine date. */
export function isChristmasSeason(now: Date = new Date()): boolean {
  const parts = monthDayFormatter.formatToParts(now);
  const month = Number(parts.find((part) => part.type === "month")?.value);
  const day = Number(parts.find((part) => part.type === "day")?.value);
  return (month === 12 && day >= 8) || (month === 1 && day <= 6);
}
