import assert from "node:assert/strict";
import { test } from "node:test";
import type { OpenStatus } from "@/lib/types/business";
import type { OpeningPeriod } from "@/lib/types/storefront";
import { dayOfWeekOf, dayOverlapError, formatRange, openStatusLabel, summarizeWeek, weeklyOverlapError } from "./opening-hours";

const p = (dayOfWeek: OpeningPeriod["dayOfWeek"], opensAt: string, closesAt: string): OpeningPeriod => ({ dayOfWeek, opensAt, closesAt });

// 2030-01-07 is a Monday; Argentina is UTC-3.
const at = (local: string) => Date.parse(`${local}-03:00`);
const status = (over: Partial<OpenStatus>): OpenStatus => ({
  state: "OPEN",
  closesAt: null,
  nextOpensAt: null,
  today: { date: "2030-01-07", kind: "REGULAR", holidayName: null, hours: [] },
  ...over,
});

test("the week groups consecutive days with the same hours and leaves closed days out", () => {
  const weekdays = [1, 2, 3, 4, 5].flatMap((d) => [p(d as 1, "09:00", "13:00"), p(d as 1, "16:00", "20:30")]);
  assert.deepEqual(summarizeWeek([...weekdays, p(7, "20:00", "02:00")]), ["Lun a Vie: 9:00 a 13:00 y 16:00 a 20:30", "Dom: 20:00 a 2:00"]);
  assert.deepEqual(summarizeWeek([]), []);
  assert.equal(formatRange({ opensAt: "00:00", closesAt: "00:00" }), "24 horas");
});

test("overlaps follow the backend rule, including past midnight and Sunday into Monday", () => {
  assert.equal(weeklyOverlapError([p(1, "09:00", "13:00"), p(1, "13:00", "15:00")]), null);
  assert.notEqual(weeklyOverlapError([p(1, "09:00", "13:00"), p(1, "12:00", "15:00")]), null);
  assert.notEqual(weeklyOverlapError([p(1, "20:00", "02:00"), p(2, "01:00", "05:00")]), null);
  assert.notEqual(weeklyOverlapError([p(7, "22:00", "03:00"), p(1, "02:00", "06:00")]), null);
  assert.equal(weeklyOverlapError([p(3, "00:00", "00:00")]), null);
  assert.notEqual(dayOverlapError([{ opensAt: "09:00", closesAt: "13:00" }, { opensAt: "12:00", closesAt: "15:00" }]), null);
});

test("weekdays are ISO", () => {
  assert.equal(dayOfWeekOf("2030-01-07"), 1);
  assert.equal(dayOfWeekOf("2030-01-13"), 7);
});

test("open, closing soon and closed labels read relative to the Argentine date", () => {
  const open = status({ closesAt: "2030-01-07T20:00:00-03:00" });
  assert.deepEqual(openStatusLabel(open, at("2030-01-07T10:00:00")), { tone: "open", label: "Abierto · cierra a las 20:00" });
  assert.deepEqual(openStatusLabel(open, at("2030-01-07T19:45:00")), { tone: "closing", label: "Cierra pronto · cierra a las 20:00" });
  // Without a clock (server render) it reads the backend's answer, relative to its "today".
  assert.deepEqual(openStatusLabel(open, null), { tone: "open", label: "Abierto · cierra a las 20:00" });

  const overnight = status({ closesAt: "2030-01-08T01:30:00-03:00" });
  assert.equal(openStatusLabel(overnight, at("2030-01-07T22:00:00"))?.label, "Abierto · cierra mañana a la 1:30");

  const closed = status({ state: "CLOSED", nextOpensAt: "2030-01-10T09:00:00-03:00" });
  assert.deepEqual(openStatusLabel(closed, at("2030-01-07T22:00:00")), { tone: "closed", label: "Cerrado · abre el jueves a las 9:00" });

  const holiday = status({ state: "CLOSED", nextOpensAt: "2030-01-08T09:00:00-03:00", today: { date: "2030-01-07", kind: "HOLIDAY_CLOSED", holidayName: "Feriado", hours: [] } });
  assert.equal(openStatusLabel(holiday, at("2030-01-07T10:00:00"))?.label, "Cerrado por feriado · abre mañana a las 9:00");

  assert.equal(openStatusLabel(status({ state: "UNKNOWN", today: null }), at("2030-01-07T10:00:00")), null);
});

test("a boundary that passes while the page is open flips the label", () => {
  const open = status({ closesAt: "2030-01-07T20:00:00-03:00" });
  assert.deepEqual(openStatusLabel(open, at("2030-01-07T20:00:00")), { tone: "closed", label: "Cerrado" });

  const closed = status({ state: "CLOSED", nextOpensAt: "2030-01-07T16:00:00-03:00" });
  assert.deepEqual(openStatusLabel(closed, at("2030-01-07T16:01:00")), { tone: "open", label: "Abierto ahora" });
});

test("a timestamp without an offset is ignored rather than read in the browser's zone", () => {
  const open = status({ closesAt: "2030-01-07T20:00:00" });
  assert.deepEqual(openStatusLabel(open, at("2030-01-07T10:00:00")), { tone: "open", label: "Abierto ahora" });
});
