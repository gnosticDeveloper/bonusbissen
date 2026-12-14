"use server";

import { backendFetch, dashboardRequest, type ActionResult } from "@/lib/api";
import { parseOrError } from "@/lib/action-helpers";
import { billingAdminToken } from "@/lib/auth/billing-admin";
import { checkSession, requireDashboardSession } from "@/lib/auth/session";
import type { Storefront } from "@/lib/types/storefront";
import type {
  Menu,
  MenuAvailabilityRequest,
  MenuCategory,
  MenuCategoryRequest,
  MenuCopyRequest,
  MenuItem,
  MenuItemRequest,
  MenuSection,
  MenuSectionRequest,
} from "@/lib/types/menu";
import { menuCategorySchema, menuIdSchema, menuItemSchema, menuSectionSchema, type MenuItemInput } from "@/schemas/menu";

/*
 * The storefront is always the one in the verified session (`sf` claim), never an id sent by the
 * browser: the menu page can only read and change the menu of the storefront the user is working in.
 * The backend still scopes every call to the caller's organization.
 */

const NO_STOREFRONT = "Elegí una sucursal para ver su menú.";

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
  cache: "no-store",
});

/** The menu of the storefront in the session, sold-out items included. Cashiers can read it too. */
export async function getMenu(): Promise<ActionResult<Menu>> {
  const { sf } = await requireDashboardSession();
  if (!sf) return { ok: false, error: NO_STOREFRONT };
  return dashboardRequest<Menu>(`/storefronts/${sf}/menu`, { cache: "no-store" });
}

/** The organization's storefronts: the current one (for the preview) and the targets of a copy. */
export async function getMenuStorefronts(): Promise<ActionResult<Storefront[]>> {
  return dashboardRequest<Storefront[]>("/storefronts", { cache: "no-store" });
}

/**
 * Every write is ADMIN-only. The layout's role check doesn't cover server actions, so each one
 * checks again (and renews an expired access token, which `proxy.ts` doesn't do for actions).
 */
async function adminContext(): Promise<ActionResult<{ token: string; storefrontId: string | undefined }>> {
  const token = await billingAdminToken();
  if (!token.ok) return token;
  const session = await checkSession(token.data, "dashboard");
  return { ok: true, data: { token: token.data, storefrontId: session.status === "valid" ? session.payload.sf : undefined } };
}

async function adminCall<T>(path: string, init: RequestInit): Promise<ActionResult<T>> {
  const context = await adminContext();
  if (!context.ok) return context;
  return backendFetch<T>(path, init, { token: context.data.token });
}

function checkId(value: string): ActionResult<string> {
  return parseOrError(menuIdSchema, value);
}

/* ---------- sections ---------- */

export async function createSection(name: string): Promise<ActionResult<MenuSection>> {
  const input = parseOrError(menuSectionSchema, { name });
  if (!input.ok) return input;
  const context = await adminContext();
  if (!context.ok) return context;
  if (!context.data.storefrontId) return { ok: false, error: NO_STOREFRONT };
  const body: MenuSectionRequest = { name: input.data.name };
  return backendFetch<MenuSection>(`/storefronts/${context.data.storefrontId}/menu/sections`, json("POST", body), { token: context.data.token });
}

export async function updateSection(id: string, name: string): Promise<ActionResult<MenuSection>> {
  const sectionId = checkId(id);
  if (!sectionId.ok) return sectionId;
  const input = parseOrError(menuSectionSchema, { name });
  if (!input.ok) return input;
  const body: MenuSectionRequest = { name: input.data.name };
  return adminCall<MenuSection>(`/menu/sections/${sectionId.data}`, json("PUT", body));
}

export async function deleteSection(id: string): Promise<ActionResult<void>> {
  const sectionId = checkId(id);
  if (!sectionId.ok) return sectionId;
  return adminCall<void>(`/menu/sections/${sectionId.data}`, { method: "DELETE", cache: "no-store" });
}

/* ---------- categories ---------- */

export async function createCategory(sectionId: string, name: string): Promise<ActionResult<MenuCategory>> {
  const parent = checkId(sectionId);
  if (!parent.ok) return parent;
  const input = parseOrError(menuCategorySchema, { name });
  if (!input.ok) return input;
  const body: MenuCategoryRequest = { name: input.data.name };
  return adminCall<MenuCategory>(`/menu/sections/${parent.data}/categories`, json("POST", body));
}

export async function updateCategory(id: string, name: string): Promise<ActionResult<MenuCategory>> {
  const categoryId = checkId(id);
  if (!categoryId.ok) return categoryId;
  const input = parseOrError(menuCategorySchema, { name });
  if (!input.ok) return input;
  const body: MenuCategoryRequest = { name: input.data.name };
  return adminCall<MenuCategory>(`/menu/categories/${categoryId.data}`, json("PUT", body));
}

export async function deleteCategory(id: string): Promise<ActionResult<void>> {
  const categoryId = checkId(id);
  if (!categoryId.ok) return categoryId;
  return adminCall<void>(`/menu/categories/${categoryId.data}`, { method: "DELETE", cache: "no-store" });
}

/* ---------- items ---------- */

function itemBody(input: MenuItemInput): ActionResult<MenuItemRequest> {
  const parsed = parseOrError(menuItemSchema, input);
  if (!parsed.ok) return parsed;
  return {
    ok: true,
    data: {
      name: parsed.data.name,
      description: parsed.data.description,
      price: parsed.data.price,
      available: parsed.data.available,
      // Always sent, even empty: on update it is the item's full list. Groups and options carry the id of
      // the saved row they edit, so the backend updates them in place and their ids (which carts hold) stay.
      optionGroups: parsed.data.optionGroups,
    },
  };
}

/** The item and all its option groups go in one request, which the backend saves in one transaction. */
export async function createItem(categoryId: string, input: MenuItemInput): Promise<ActionResult<MenuItem>> {
  const parent = checkId(categoryId);
  if (!parent.ok) return parent;
  const body = itemBody(input);
  if (!body.ok) return body;
  return adminCall<MenuItem>(`/menu/categories/${parent.data}/items`, json("POST", body.data));
}

/** Same single transaction as `createItem`: either the item and every group are saved, or nothing is. */
export async function updateItem(id: string, input: MenuItemInput): Promise<ActionResult<MenuItem>> {
  const itemId = checkId(id);
  if (!itemId.ok) return itemId;
  const body = itemBody(input);
  if (!body.ok) return body;
  return adminCall<MenuItem>(`/menu/items/${itemId.data}`, json("PUT", body.data));
}

export async function setItemAvailability(id: string, available: boolean): Promise<ActionResult<MenuItem>> {
  const itemId = checkId(id);
  if (!itemId.ok) return itemId;
  const body: MenuAvailabilityRequest = { available: Boolean(available) };
  return adminCall<MenuItem>(`/menu/items/${itemId.data}/availability`, json("PATCH", body));
}

export async function deleteItem(id: string): Promise<ActionResult<void>> {
  const itemId = checkId(id);
  if (!itemId.ok) return itemId;
  return adminCall<void>(`/menu/items/${itemId.data}`, { method: "DELETE", cache: "no-store" });
}

/* ---------- copy ---------- */

/**
 * Copies the current storefront's menu into `targetStorefrontId`, which must belong to the same
 * organization and still have no menu (the backend refuses to merge or overwrite).
 */
export async function copyMenuTo(targetStorefrontId: string): Promise<ActionResult<Menu>> {
  const target = checkId(targetStorefrontId);
  if (!target.ok) return target;
  const context = await adminContext();
  if (!context.ok) return context;
  const source = context.data.storefrontId;
  if (!source) return { ok: false, error: NO_STOREFRONT };
  if (source === target.data) return { ok: false, error: "Elegí una sucursal distinta de la actual." };
  const body: MenuCopyRequest = { sourceStorefrontId: source };
  return backendFetch<Menu>(`/storefronts/${target.data}/menu/copy`, json("POST", body), { token: context.data.token });
}
