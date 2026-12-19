/** ISO weekday: 1 = lunes … 7 = domingo. */
export type DayOfWeek = 1 | 2 | 3 | 4 | 5 | 6 | 7;

/**
 * One open interval of the weekly schedule, times as "HH:mm". `closesAt` earlier than `opensAt`
 * runs past midnight into the next day; equal times mean open 24 hours. A weekday with no
 * interval is closed.
 */
export interface OpeningPeriod {
  dayOfWeek: DayOfWeek;
  opensAt: string;
  closesAt: string;
}

/** An open interval within one date, times as "HH:mm" (same rules as `OpeningPeriod`). */
export interface TimeRange {
  opensAt: string;
  closesAt: string;
}

/**
 * A storefront's override for one date ("YYYY-MM-DD"). `closed`: closed all day. Not closed with
 * `hours`: those replace the weekly ones. Not closed and no hours: the weekly hours apply, even on a holiday.
 */
export interface HourException {
  date: string;
  closed: boolean;
  hours: TimeRange[];
}

/** FIXED: inamovible, MOVABLE: trasladable, BRIDGE: día no laborable con fines turísticos. */
type HolidayType = "FIXED" | "MOVABLE" | "BRIDGE";

/** A national holiday; every storefront is closed on it unless it sets an override. */
export interface Holiday {
  date: string;
  name: string;
  type: HolidayType;
}

export interface Storefront {
  id: string;
  name: string;
  online: boolean;
  address: string | null;
  city: string | null;
  province: string | null;
  category: string | null;
  color: string | null;
  /** Weekly schedule, sorted by day and opening time. Edited on its own (PUT /storefronts/{id}/hours). */
  hours: OpeningPeriod[];
  iconUrl: string | null;
  description: string | null;
  active: boolean;
}

/** Create/update body. `hours` is left out: on update the backend then keeps the current schedule. */
export interface StorefrontPayload {
  name: string;
  online: boolean;
  address?: string;
  city?: string;
  province?: string;
  category?: string;
  color?: string;
  description?: string;
  active?: boolean;
}

export interface StorefrontDiscoverInfo {
  id: string;
  name: string;
  orgName: string;
  color: string;
  iconUrl: string | null;
  pointLabel: string | null;
  orgLogoUrl: string | null;
  orgBannerUrl: string | null;
}
