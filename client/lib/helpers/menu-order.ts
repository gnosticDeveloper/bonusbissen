import { openStatusLabel } from "@/lib/helpers/opening-hours";
import type { OpenStatus } from "@/lib/types/business";
import type { Menu, MenuItem, MenuOptionGroup } from "@/lib/types/menu";
import { ORDER_LIMITS, type CreateOrderRequest } from "@/lib/types/order";

/* ---------- search ---------- */

/** Lowercase, no accents, single spaces: "Café  con LECHE" → "cafe con leche". */
function normalizeSearch(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * The menu narrowed to what matches `query`, keeping the section → category → item shape.
 * Every word must appear in the item's name or description, or in its category or section
 * name (so "bebidas" lists the whole category). Empty levels are dropped.
 */
export function filterMenu(menu: Menu, query: string): Menu {
  const words = normalizeSearch(query).split(" ").filter(Boolean);
  if (words.length === 0) return menu;

  const sections = menu.sections
    .map((section) => ({
      ...section,
      categories: section.categories
        .map((category) => ({
          ...category,
          items: category.items.filter((item) => {
            const haystack = normalizeSearch([section.name, category.name, item.name, item.description ?? ""].join(" "));
            return words.every((word) => haystack.includes(word));
          }),
        }))
        .filter((category) => category.items.length > 0),
    }))
    .filter((section) => section.categories.length > 0);

  return { ...menu, sections };
}

/* ---------- option selection ---------- */

/** Chosen option ids per group id. */
export type Selection = Record<string, string[]>;

/** A group picks one option at most: radios, and picking another replaces the choice. */
export function isSingleChoice(group: MenuOptionGroup): boolean {
  return group.maxSelect === 1;
}

/**
 * The group's picks after the customer taps `optionId`. Single choice: replaces the pick (or
 * clears it when the group is optional and the same option is tapped again). Multiple: toggles,
 * and ignores a new pick once `maxSelect` is reached.
 */
export function toggleOption(group: MenuOptionGroup, current: string[], optionId: string): string[] {
  const selected = current.includes(optionId);
  if (isSingleChoice(group)) {
    if (selected) return group.minSelect > 0 ? current : [];
    return [optionId];
  }
  if (selected) return current.filter((id) => id !== optionId);
  if (current.length >= group.maxSelect) return current;
  return [...current, optionId];
}

export function groupSatisfied(group: MenuOptionGroup, picks: string[]): boolean {
  return picks.length >= group.minSelect && picks.length <= group.maxSelect;
}

/** Groups that still need picks, in menu order. */
export function missingGroups(item: MenuItem, selection: Selection): MenuOptionGroup[] {
  return item.optionGroups.filter((group) => !groupSatisfied(group, selection[group.id] ?? []));
}

/** "Obligatorio · elegí 1", "Obligatorio · elegí 2 a 3", "Opcional · hasta 2". */
export function groupRuleLabel(group: MenuOptionGroup): string {
  if (group.minSelect <= 0) return group.maxSelect === 1 ? "Opcional" : `Opcional · hasta ${group.maxSelect}`;
  if (group.minSelect === group.maxSelect) return `Obligatorio · elegí ${group.minSelect}`;
  return `Obligatorio · elegí ${group.minSelect} a ${group.maxSelect}`;
}

/* ---------- cart lines ---------- */

interface CartLineOption {
  id: string;
  groupId: string;
  groupName: string;
  name: string;
  priceDelta: number;
}

/**
 * One line of the cart. Names and prices are a copy for display only: they are refreshed
 * against the current menu on every visit (`reconcileCart`) and the backend prices the order.
 */
export interface CartLine {
  key: string;
  itemId: string;
  name: string;
  basePrice: number;
  options: CartLineOption[];
  quantity: number;
  note: string;
}

/** Same item, same options and same note: one line with a larger quantity. */
function lineKey(itemId: string, optionIds: string[], note: string): string {
  return [itemId, [...optionIds].sort().join(","), normalizeSearch(note)].join("|");
}

/** Builds a line from a complete selection, options in menu order. */
export function buildLine(item: MenuItem, selection: Selection, quantity: number, note: string): CartLine {
  const options: CartLineOption[] = item.optionGroups.flatMap((group) =>
    group.options
      .filter((option) => (selection[group.id] ?? []).includes(option.id))
      .map((option) => ({ id: option.id, groupId: group.id, groupName: group.name, name: option.name, priceDelta: option.priceDelta })),
  );
  const cleanNote = note.trim().slice(0, ORDER_LIMITS.noteLength);
  return {
    key: lineKey(item.id, options.map((option) => option.id), cleanNote),
    itemId: item.id,
    name: item.name,
    basePrice: item.price,
    options,
    quantity: clampQuantity(quantity),
    note: cleanNote,
  };
}

export function clampQuantity(quantity: number): number {
  if (!Number.isFinite(quantity)) return 1;
  return Math.min(ORDER_LIMITS.maxQuantity, Math.max(1, Math.trunc(quantity)));
}

/** Rounded to cents, so float sums never show "$ 10.000,0000001". */
function cents(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Item price plus every chosen option's surcharge, for one unit. */
export function unitPrice(item: MenuItem, selection: Selection): number {
  const extras = item.optionGroups.reduce(
    (total, group) =>
      total + group.options.filter((option) => (selection[group.id] ?? []).includes(option.id)).reduce((sum, option) => sum + option.priceDelta, 0),
    0,
  );
  return cents(item.price + extras);
}

export function lineUnitPrice(line: CartLine): number {
  return cents(line.basePrice + line.options.reduce((sum, option) => sum + option.priceDelta, 0));
}

export function lineTotal(line: CartLine): number {
  return cents(lineUnitPrice(line) * line.quantity);
}

export function cartTotal(lines: CartLine[]): number {
  return cents(lines.reduce((total, line) => total + lineTotal(line), 0));
}

export function cartCount(lines: CartLine[]): number {
  return lines.reduce((total, line) => total + line.quantity, 0);
}

/** Adds `line`, merging it into an equal line (capped at the max quantity). */
export function addLine(lines: CartLine[], line: CartLine): CartLine[] {
  const existing = lines.find((candidate) => candidate.key === line.key);
  if (!existing) return [...lines, line];
  return lines.map((candidate) => (candidate.key === line.key ? { ...candidate, quantity: clampQuantity(candidate.quantity + line.quantity) } : candidate));
}

/* ---------- reconciling with the current menu ---------- */

export interface ReconcileResult {
  lines: CartLine[];
  /** Names of the lines that were dropped: the item, an option, or the option rules changed. */
  removed: string[];
  /** Whether any kept line got a new name or price. */
  changed: boolean;
}

/**
 * Re-reads every saved line against the public menu (which already leaves out sold-out items
 * and options). A line survives only if its item and every option still exist and its picks
 * still satisfy each group's rules; survivors take the current names and prices. Ids survive an
 * admin's edit of the item, so a renamed or repriced option keeps its line; a removed or sold-out
 * option drops it rather than being guessed.
 */
export function reconcileCart(lines: CartLine[], menu: Menu): ReconcileResult {
  const items = new Map<string, MenuItem>();
  for (const section of menu.sections) {
    for (const category of section.categories) {
      for (const item of category.items) items.set(item.id, item);
    }
  }

  const kept: CartLine[] = [];
  const removed: string[] = [];
  let changed = false;

  for (const line of lines) {
    const item = items.get(line.itemId);
    if (!item) {
      removed.push(line.name);
      continue;
    }
    const selection: Selection = {};
    let valid = true;
    for (const option of line.options) {
      const group = item.optionGroups.find((candidate) => candidate.options.some((o) => o.id === option.id));
      if (!group) {
        valid = false;
        break;
      }
      selection[group.id] = [...(selection[group.id] ?? []), option.id];
    }
    if (!valid || missingGroups(item, selection).length > 0) {
      removed.push(line.name);
      continue;
    }
    const fresh = buildLine(item, selection, line.quantity, line.note);
    if (fresh.name !== line.name || lineTotal(fresh) !== lineTotal(line) || fresh.options.some((option, i) => option.name !== line.options[i]?.name)) {
      changed = true;
    }
    // Two old lines can become equal after an edit; merge them.
    const index = kept.findIndex((candidate) => candidate.key === fresh.key);
    if (index >= 0) kept[index] = { ...kept[index], quantity: clampQuantity(kept[index].quantity + fresh.quantity) };
    else kept.push(fresh);
  }

  return { lines: kept, removed, changed };
}

/* ---------- checkout ---------- */

/**
 * A random v4 UUID for the `Idempotency-Key` header. `crypto.randomUUID` only exists on https (and
 * localhost), so plain-http testing from a phone falls back to `getRandomValues`, which exists everywhere.
 */
export function newIdempotencyKey(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function toOrderRequest(storefrontId: string, lines: CartLine[], tableNumber?: number | null): CreateOrderRequest {
  return {
    storefrontId,
    ...(tableNumber != null ? { tableNumber } : {}),
    lines: lines.map((line) => ({
      itemId: line.itemId,
      optionIds: line.options.map((option) => option.id),
      quantity: line.quantity,
      ...(line.note ? { note: line.note } : {}),
    })),
  };
}

/**
 * Whether the storefront is closed right now by its configured hours (holidays and special
 * dates included, as the backend computed them). A storefront without a schedule (`UNKNOWN`,
 * e.g. online-only) is not blocked. With `now` null it trusts the backend's answer as is.
 */
export function orderingClosed(status: OpenStatus | null | undefined, now: number | null): boolean {
  return openStatusLabel(status, now)?.tone === "closed";
}
