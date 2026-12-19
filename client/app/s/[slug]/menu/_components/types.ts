import type { OpenStatus } from "@/lib/types/business";

/** What the menu and cart need about the storefront, read from the public discover card. */
export interface MenuStorefront {
  id: string;
  name: string;
  orgName: string;
  color: string | null;
  logoUrl: string | null;
  openStatus: OpenStatus | null;
}
