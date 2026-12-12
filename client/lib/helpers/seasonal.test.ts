import assert from "node:assert/strict";
import { test } from "node:test";
import { isChristmasSeason } from "./seasonal";

// Argentina is UTC-3 all year: midnight there is 03:00 UTC.
test("the season starts on December 8, Argentine time", () => {
  assert.equal(isChristmasSeason(new Date("2026-12-08T02:59:59Z")), false); // Dec 7, 23:59 in Buenos Aires
  assert.equal(isChristmasSeason(new Date("2026-12-08T03:00:00Z")), true);
});

test("the season covers the turn of the year", () => {
  assert.equal(isChristmasSeason(new Date("2026-12-25T12:00:00Z")), true);
  assert.equal(isChristmasSeason(new Date("2026-12-31T23:00:00Z")), true);
  assert.equal(isChristmasSeason(new Date("2027-01-01T12:00:00Z")), true);
});

test("the season ends after January 6, Argentine time", () => {
  assert.equal(isChristmasSeason(new Date("2027-01-07T02:59:59Z")), true); // Jan 6, 23:59 in Buenos Aires
  assert.equal(isChristmasSeason(new Date("2027-01-07T03:00:00Z")), false);
});

test("the rest of the year has no decorations", () => {
  assert.equal(isChristmasSeason(new Date("2026-06-15T12:00:00Z")), false);
  assert.equal(isChristmasSeason(new Date("2026-11-30T12:00:00Z")), false);
  assert.equal(isChristmasSeason(new Date("2027-02-01T12:00:00Z")), false);
});
