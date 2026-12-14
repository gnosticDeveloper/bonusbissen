import { MENU_LIMITS, type MenuItemInput } from "@/schemas/menu";
import type { Menu, MenuCategory, MenuItem, MenuOptionGroup, MenuSection } from "@/lib/types/menu";

/* ---------- money ---------- */

// Menu prices read like a printed menu: "$ 11.200", and decimals only when there are cents.
const priceFormatter = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "ARS",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export function formatMenuPrice(value: number): string {
  return priceFormatter.format(value);
}

/**
 * Reads a price typed the Argentine way: "11200", "11.200", "11.200,50", "$ 9.500" or "12,5".
 * A comma is the decimal separator; dots are thousands separators when they group three digits.
 * Returns `null` for anything that isn't a plain non-negative amount.
 */
export function parseMenuPrice(raw: string): number | null {
  let text = raw.replace(/[$\s]/g, "");
  if (!text) return null;
  if (text.includes(",")) {
    text = text.replace(/\./g, "").replace(",", ".");
  } else if (/^\d{1,3}(\.\d{3})+$/.test(text)) {
    text = text.replace(/\./g, "");
  }
  if (!/^\d+(\.\d+)?$/.test(text)) return null;
  const value = Number(text);
  return Number.isFinite(value) ? value : null;
}

/** The value an input shows for a stored price: no thousands dots, comma for cents. */
function priceToInput(value: number): string {
  return String(value).replace(".", ",");
}

/* ---------- counts and copy ---------- */

export function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

export function sectionItemCount(section: MenuSection): number {
  return section.categories.reduce((total, category) => total + category.items.length, 0);
}

export function optionGroupsLabel(count: number): string {
  return count === 0 ? "Sin opciones" : plural(count, "grupo de opciones", "grupos de opciones");
}

/** The pick rule in plain words, e.g. "El cliente elige 1 opción" or "Puede elegir hasta 3". */
export function selectionRule(min: number, max: number): string {
  if (min <= 0) return max === 1 ? "Opcional: puede elegir 1 opción" : `Opcional: puede elegir hasta ${max}`;
  if (min === max) return `El cliente elige ${plural(max, "opción", "opciones")}`;
  return `El cliente elige entre ${min} y ${max} opciones`;
}


/* ---------- lookups ---------- */

export type CategoryLocation = { section: MenuSection; category: MenuCategory };

export function findCategory(menu: Menu, categoryId: string | null): CategoryLocation | null {
  if (!categoryId) return null;
  for (const section of menu.sections) {
    const category = section.categories.find((candidate) => candidate.id === categoryId);
    if (category) return { section, category };
  }
  return null;
}

/* ---------- item form draft ---------- */

let keySequence = 0;
/** Stable React keys for rows, including new ones that don't have a server id yet. */
function draftKey(): string {
  keySequence += 1;
  return `draft-${keySequence}`;
}

/** `id`: the saved option or group the row edits, sent back so the backend keeps it (and the carts that hold it). */
export type OptionDraft = { key: string; id?: string; name: string; price: string; available: boolean };
export type GroupDraft = { key: string; id?: string; name: string; min: number; max: number; options: OptionDraft[] };
export type ItemDraft = {
  name: string;
  categoryId: string;
  price: string;
  description: string;
  available: boolean;
  groups: GroupDraft[];
};

export function emptyOption(): OptionDraft {
  return { key: draftKey(), name: "", price: "", available: true };
}

export function emptyGroup(): GroupDraft {
  return { key: draftKey(), name: "", min: 1, max: 1, options: [emptyOption()] };
}

function groupToDraft(group: MenuOptionGroup): GroupDraft {
  return {
    key: draftKey(),
    id: group.id,
    name: group.name,
    min: group.minSelect,
    max: group.maxSelect,
    options: group.options.map((option) => ({
      key: draftKey(),
      id: option.id,
      name: option.name,
      price: option.priceDelta ? priceToInput(option.priceDelta) : "",
      // Kept so saving the item doesn't put back an option that was marked sold out.
      available: option.available,
    })),
  };
}

export function itemToDraft(item: MenuItem | null, categoryId: string): ItemDraft {
  if (!item) return { name: "", categoryId, price: "", description: "", available: true, groups: [] };
  return {
    name: item.name,
    categoryId,
    price: priceToInput(item.price),
    description: item.description ?? "",
    available: item.available,
    groups: item.optionGroups.map(groupToDraft),
  };
}

type OptionErrors = { name?: string; price?: string };
export type GroupErrors = { name?: string; rule?: string; options?: string; byOption: Record<string, OptionErrors> };
export type ItemErrors = {
  name?: string;
  category?: string;
  price?: string;
  description?: string;
  groups?: string;
  byGroup: Record<string, GroupErrors>;
};

function priceError(raw: string, { required }: { required: boolean }): string | undefined {
  if (!raw.trim()) return required ? "Escribí el precio. Si es sin cargo, poné 0." : undefined;
  const value = parseMenuPrice(raw);
  if (value === null) return "Escribí solo números, por ejemplo 11200 o 11200,50.";
  if (value > MENU_LIMITS.maxPrice) return "El precio es demasiado alto.";
  if (Math.abs(Math.round(value * 100) - value * 100) > 1e-6) return "Usá como máximo dos decimales.";
  return undefined;
}

function nameError(raw: string, max: number, empty: string): string | undefined {
  const value = raw.trim();
  if (!value) return empty;
  if (value.length > max) return `Puede tener hasta ${max} caracteres (tiene ${value.length}).`;
  return undefined;
}

/** Client-side mirror of the backend's rules, with one message per field. */
export function validateItemDraft(draft: ItemDraft): { errors: ItemErrors; valid: boolean } {
  const errors: ItemErrors = { byGroup: {} };
  let valid = true;
  const set = <K extends keyof ItemErrors>(key: K, message: ItemErrors[K] | undefined) => {
    if (message) {
      errors[key] = message;
      valid = false;
    }
  };

  set("name", nameError(draft.name, MENU_LIMITS.itemName, "Escribí el nombre del plato."));
  set("category", draft.categoryId ? undefined : "Elegí una categoría.");
  set("price", priceError(draft.price, { required: true }));
  if (draft.description.trim().length > MENU_LIMITS.itemDescription) {
    set("description", `La descripción puede tener hasta ${MENU_LIMITS.itemDescription} caracteres.`);
  }
  if (draft.groups.length > MENU_LIMITS.groupsPerItem) {
    set("groups", `Un plato puede tener hasta ${MENU_LIMITS.groupsPerItem} grupos de opciones.`);
  }

  for (const group of draft.groups) {
    const groupErrors: GroupErrors = { byOption: {} };
    groupErrors.name = nameError(group.name, MENU_LIMITS.groupName, "Escribí un nombre para el grupo, por ejemplo Tamaño.");
    if (group.options.length === 0) groupErrors.options = "Agregá al menos una opción.";
    else if (group.options.length > MENU_LIMITS.optionsPerGroup) groupErrors.options = `Un grupo puede tener hasta ${MENU_LIMITS.optionsPerGroup} opciones.`;
    if (group.max < 1) groupErrors.rule = "El cliente tiene que poder elegir al menos 1 opción.";
    else if (group.max < group.min) groupErrors.rule = `Si es obligatorio elegir ${group.min}, tiene que poder elegir al menos ${group.min}.`;
    else if (group.options.length > 0 && group.max > group.options.length) {
      groupErrors.rule = `Hay ${plural(group.options.length, "opción", "opciones")}: no puede elegir ${group.max}.`;
    }
    for (const option of group.options) {
      const optionErrors: OptionErrors = {
        name: nameError(option.name, MENU_LIMITS.optionName, "Escribí el nombre de la opción."),
        price: priceError(option.price, { required: false }),
      };
      if (optionErrors.name || optionErrors.price) groupErrors.byOption[option.key] = optionErrors;
    }
    if (groupErrors.name || groupErrors.rule || groupErrors.options || Object.keys(groupErrors.byOption).length > 0) {
      errors.byGroup[group.key] = groupErrors;
      valid = false;
    }
  }

  return { errors, valid };
}

/** The request body for a draft that passed `validateItemDraft`. */
export function draftToInput(draft: ItemDraft): MenuItemInput {
  return {
    name: draft.name.trim(),
    description: draft.description.trim() || null,
    price: parseMenuPrice(draft.price) ?? 0,
    available: draft.available,
    optionGroups: draft.groups.map((group) => ({
      ...(group.id ? { id: group.id } : {}),
      name: group.name.trim(),
      minSelect: group.min,
      maxSelect: group.max,
      options: group.options.map((option) => ({
        ...(option.id ? { id: option.id } : {}),
        name: option.name.trim(),
        priceDelta: parseMenuPrice(option.price) ?? 0,
        available: option.available,
      })),
    })),
  };
}
