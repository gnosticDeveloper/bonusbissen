import { guideKey } from "./storage";
import type { GuideStep } from "./types";

/** `first`: never seen. `update`: steps added after the user finished the tour. `replay`: asked for from Ayuda. */
export type TourMode = "first" | "update" | "replay";

export type TourStep = GuideStep & { isNew: boolean };

export type TourPlan = {
  mode: TourMode;
  steps: TourStep[];
  /** Keys of the other audience's version of the steps being shown: mark them seen so they never show too. */
  skippedKeys: string[];
};

type PlanInput = {
  viewId: string;
  /** The view's steps, already filtered by role. */
  steps: GuideStep[];
  /** Step keys this device has already seen. */
  seen: Set<string>;
  replaying: boolean;
  /** Whether a `data-guide` target is on screen right now. */
  isOnScreen: (target: string) => boolean;
};

/**
 * Decides what the tour shows on this visit, or `null` when there is nothing to show.
 * Someone who has seen any step of the view is "returning": they get the steps they haven't seen,
 * and for split explanations, the `returning` ("what's new") version instead of the onboarding one.
 */
export function planTour({ viewId, steps, seen, replaying, isOnScreen }: PlanInput): TourPlan | null {
  const key = (step: GuideStep) => guideKey(viewId, step.id);
  const seenBefore = steps.some((step) => seen.has(key(step)));
  const mode: TourMode = replaying ? "replay" : seenBefore ? "update" : "first";
  const audience = mode === "update" ? "returning" : "new";
  // A step whose target isn't on screen stays unseen and waits for a visit where it is.
  const onScreen = (step: GuideStep) => !step.target || isOnScreen(step.target);

  const pending = steps.filter((step) => (!step.audience || step.audience === audience) && (replaying || !seen.has(key(step))) && onScreen(step));
  if (pending.length === 0) return null;

  const showsSplitStep = pending.some((step) => step.audience);
  const skippedKeys = showsSplitStep ? steps.filter((step) => step.audience && step.audience !== audience && onScreen(step)).map(key) : [];

  return {
    mode,
    // Only steps declared as added later read "Nuevo"; others may just have had no target on an earlier visit.
    steps: pending.map((step) => ({ ...step, isNew: mode === "update" && Boolean(step.addedOn) })),
    skippedKeys,
  };
}
