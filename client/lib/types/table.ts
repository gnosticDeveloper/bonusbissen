/**
 * Tables of a physical storefront (`/storefronts/{storefrontId}/tables`). Mirrors the backend's
 * `TableResponse`, `TableRequest` and `TablePatchRequest`. Online storefronts have no tables.
 *
 * The backend offers list (admins and cashiers), create and partial update (admins only).
 * There is no endpoint to delete a table.
 */
export interface StorefrontTable {
  id: string;
  storefrontId: string;
  /** Unique per storefront, 1…999. What the table QR carries and what orders record. */
  number: number;
  name: string;
  /** Staff only; never shown to customers. */
  staffNote: string | null;
}

export interface TableCreateRequest {
  name: string;
  number: number;
  /** Optional; blank is stored as no note. */
  staffNote?: string;
}

/** Every field is optional and a missing one is left as is. An empty `staffNote` clears the note. */
export interface TablePatchRequest {
  name?: string;
  number?: number;
  staffNote?: string;
}

/** Mirrors the bean-validation limits of the backend's table request DTOs. */
export const TABLE_LIMITS = {
  name: 80,
  staffNote: 500,
  minNumber: 1,
  maxNumber: 999,
} as const;
