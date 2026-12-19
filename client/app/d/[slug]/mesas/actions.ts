"use server";

import { z } from "zod";
import { backendFetch, dashboardRequest, type ActionResult } from "@/lib/api";
import { parseOrError } from "@/lib/action-helpers";
import { billingAdminToken } from "@/lib/auth/billing-admin";
import { checkSession, requireDashboardSession } from "@/lib/auth/session";
import { countByTable } from "@/lib/helpers/table-qr";
import type { StorefrontTable, TableCreateRequest, TablePatchRequest } from "@/lib/types/table";
import { tableIdSchema, tableSchema, type TableInput } from "@/schemas/table";

/*
 * The storefront is always the one in the verified session (`sf` claim), never an id sent by the
 * browser. The backend still scopes every call to the caller's organization, and only lets a
 * cashier read the storefront their session is signed into.
 *
 * The backend has no endpoint to delete a table, so there is no delete action.
 */

const NO_STOREFRONT = "Elegí una sucursal para ver sus mesas.";

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
  cache: "no-store",
});

/** The tables of the storefront in the session, by number. Cashiers can read them too. */
export async function getTables(): Promise<ActionResult<StorefrontTable[]>> {
  const { sf } = await requireDashboardSession();
  if (!sf) return { ok: false, error: NO_STOREFRONT };
  return dashboardRequest<StorefrontTable[]>(`/storefronts/${sf}/tables`, { cache: "no-store" });
}

/* ---------- pending orders per table ---------- */

const ORDERS_PAGE_SIZE = 100; // the backend's MAX_PAGE_SIZE for GET /orders
const MAX_ORDER_PAGES = 5;

/** Only what this page reads. Spring's `Page` JSON always carries `content`. */
const ordersPageSchema = z.object({
  content: z.array(z.object({ tableNumber: z.number().int().nullable().optional() })),
});

export type PendingByTable = {
  /** Paid orders still waiting for staff, keyed by table number. */
  counts: Record<number, number>;
  /** More pending orders exist than were read: counts are a lower bound. */
  truncated: boolean;
};

/**
 * Counts PENDING orders (paid, not yet acknowledged by staff) per table number, for the
 * storefront in the session. Orders keep only the table's number, so an order placed before a
 * table changed its number counts under the old number.
 */
export async function getPendingOrdersByTable(): Promise<ActionResult<PendingByTable>> {
  const { sf } = await requireDashboardSession();
  if (!sf) return { ok: false, error: NO_STOREFRONT };

  const orders: z.infer<typeof ordersPageSchema>["content"] = [];
  for (let page = 0; page < MAX_ORDER_PAGES; page++) {
    const query = new URLSearchParams({ status: "PENDING", storefrontId: sf, page: String(page), size: String(ORDERS_PAGE_SIZE) });
    const result = await dashboardRequest<unknown>(`/orders?${query}`, { cache: "no-store" });
    if (!result.ok) return result;
    const parsed = ordersPageSchema.safeParse(result.data);
    if (!parsed.success) return { ok: false, error: "No pudimos leer los pedidos pendientes." };
    orders.push(...parsed.data.content);
    if (parsed.data.content.length < ORDERS_PAGE_SIZE) return { ok: true, data: { counts: countByTable(orders), truncated: false } };
  }
  return { ok: true, data: { counts: countByTable(orders), truncated: true } };
}

/* ---------- writes (ADMIN only) ---------- */

/**
 * The layout's role check doesn't cover server actions, so each write checks again (and renews an
 * expired access token, which `proxy.ts` doesn't do for actions).
 */
async function adminContext(): Promise<ActionResult<{ token: string; storefrontId: string }>> {
  const token = await billingAdminToken();
  if (!token.ok) return token;
  const session = await checkSession(token.data, "dashboard");
  const storefrontId = session.status === "valid" ? session.payload.sf : undefined;
  if (!storefrontId) return { ok: false, error: NO_STOREFRONT };
  return { ok: true, data: { token: token.data, storefrontId } };
}

export async function createTable(input: TableInput): Promise<ActionResult<StorefrontTable>> {
  const parsed = parseOrError(tableSchema, input);
  if (!parsed.ok) return parsed;
  const context = await adminContext();
  if (!context.ok) return context;
  const body: TableCreateRequest = { name: parsed.data.name, number: parsed.data.number };
  if (parsed.data.staffNote) body.staffNote = parsed.data.staffNote;
  return backendFetch<StorefrontTable>(`/storefronts/${context.data.storefrontId}/tables`, json("POST", body), { token: context.data.token });
}

/**
 * Sends only the fields that changed, so a concurrent edit to another field isn't overwritten.
 * An empty `staffNote` clears the note.
 */
export async function updateTable(id: string, changes: Partial<TableInput>): Promise<ActionResult<StorefrontTable>> {
  const tableId = parseOrError(tableIdSchema, id);
  if (!tableId.ok) return tableId;
  const parsed = parseOrError(tableSchema.partial(), changes);
  if (!parsed.ok) return parsed;
  const body: TablePatchRequest = {};
  if (parsed.data.name !== undefined) body.name = parsed.data.name;
  if (parsed.data.number !== undefined) body.number = parsed.data.number;
  if (parsed.data.staffNote !== undefined) body.staffNote = parsed.data.staffNote;
  if (Object.keys(body).length === 0) return { ok: false, error: "No hay cambios para guardar." };
  const context = await adminContext();
  if (!context.ok) return context;
  return backendFetch<StorefrontTable>(`/storefronts/${context.data.storefrontId}/tables/${tableId.data}`, json("PATCH", body), {
    token: context.data.token,
  });
}
