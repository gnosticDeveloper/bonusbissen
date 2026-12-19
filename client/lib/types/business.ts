import { Reward } from "@/lib/types/reward";
import type { OpeningPeriod, TimeRange } from "@/lib/types/storefront";

/** UNKNOWN: an online storefront or one without a weekly schedule; no label is shown. */
type OpenState = "OPEN" | "CLOSED" | "UNKNOWN";

/**
 * What sets today's hours. REGULAR: the weekly ones. HOLIDAY_CLOSED: a holiday, closed by default.
 * HOLIDAY_OPEN: a holiday the storefront opens with its weekly hours. SPECIAL: special hours today.
 * CLOSED: closed today by the storefront's choice.
 */
type DayKind = "REGULAR" | "HOLIDAY_CLOSED" | "HOLIDAY_OPEN" | "SPECIAL" | "CLOSED";

/** Computed by the backend in Argentine time when the response was built. Timestamps carry their offset. */
export type OpenStatus = {
  state: OpenState;
  /** When the current opening ends; null when closed or when it doesn't end within a week. */
  closesAt: string | null;
  /** When a closed storefront opens next; null when open or nothing within a week. */
  nextOpensAt: string | null;
  /** Today's hours (intervals starting today); null when the state is UNKNOWN. */
  today: { date: string; kind: DayKind; holidayName: string | null; hours: TimeRange[] } | null;
};

export type Business = {
  id: string;
  name: string;
  orgName: string;
  category: string;
  description: string;
  color: string;
  logoUrl: string | null;
  orgLogoUrl: string | null;
  orgBannerUrl: string | null;
  pointLabel: string;
  points: number;
  rewards: Reward[];
  address: { street: string; city: string; province: string };
  hours: OpeningPeriod[];
  openStatus: OpenStatus;
};

export type Location = {
  id: string;
  name: string;
};
