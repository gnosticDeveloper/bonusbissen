import assert from "node:assert/strict";
import { test } from "node:test";
import { planTour } from "./plan";
import type { GuideStep } from "./types";

const body = null;
// Mirrors the audit guide: original desktop steps, a split mobile explanation, and a shared help step.
const STEPS: GuideStep[] = [
  { id: "filters", target: "desktop-filters", title: "", body },
  { id: "records", target: "desktop-records", title: "", body },
  { id: "mobile-filters", target: "mobile-button", audience: "new", addedOn: "2026-12-16", title: "", body },
  { id: "mobile-whats-new-filters", target: "mobile-button", audience: "returning", addedOn: "2026-12-16", title: "", body },
  { id: "help", target: "help-button", title: "", body },
];

const onMobile = (target: string) => ["mobile-button", "help-button"].includes(target);
const onDesktop = (target: string) => ["desktop-filters", "desktop-records", "help-button"].includes(target);
const plan = (seen: string[], isOnScreen: (target: string) => boolean, replaying = false) =>
  planTour({ viewId: "audit", steps: STEPS, seen: new Set(seen), replaying, isOnScreen });
const ids = (result: ReturnType<typeof plan>) => result?.steps.map((step) => step.id);

test("a first-time mobile user gets the onboarding version, and the what's-new version is retired", () => {
  const result = plan([], onMobile);
  assert.equal(result?.mode, "first");
  assert.deepEqual(ids(result), ["mobile-filters", "help"]);
  assert.deepEqual(result?.skippedKeys, ["audit.mobile-whats-new-filters"]);
  assert.ok(result?.steps.every((step) => !step.isNew));
});

test("someone who finished the old tour gets only the what's-new version, marked Nuevo", () => {
  const result = plan(["audit.filters", "audit.records", "audit.help"], onMobile);
  assert.equal(result?.mode, "update");
  assert.deepEqual(ids(result), ["mobile-whats-new-filters"]);
  assert.equal(result?.steps[0].isNew, true);
  assert.deepEqual(result?.skippedKeys, ["audit.mobile-filters"]);
});

test("after either version was shown, nothing is left to show on mobile", () => {
  assert.equal(plan(["audit.mobile-filters", "audit.mobile-whats-new-filters", "audit.help"], onMobile), null);
  assert.equal(plan(["audit.filters", "audit.records", "audit.help", "audit.mobile-filters", "audit.mobile-whats-new-filters"], onMobile), null);
});

test("on desktop, mobile-only steps are neither shown nor retired", () => {
  const result = plan([], onDesktop);
  assert.deepEqual(ids(result), ["filters", "records", "help"]);
  assert.deepEqual(result?.skippedKeys, []);
});

test("a replay from Ayuda shows the onboarding version even to returning users", () => {
  const result = plan(["audit.filters", "audit.records", "audit.help", "audit.mobile-whats-new-filters"], onMobile, true);
  assert.equal(result?.mode, "replay");
  assert.deepEqual(ids(result), ["mobile-filters", "help"]);
});
