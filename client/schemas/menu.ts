import { z } from "zod";

/** Mirrors the bean-validation limits of the backend's menu request DTOs. */
export const MENU_LIMITS = {
  sectionName: 120,
  categoryName: 120,
  itemName: 160,
  itemDescription: 2000,
  groupName: 120,
  optionName: 120,
  groupsPerItem: 20,
  optionsPerGroup: 50,
  /** `@DecimalMax("9999999999.99")` on prices and price deltas. */
  maxPrice: 9_999_999_999.99,
} as const;

const id = z.uuid("No pudimos identificar el elemento.");

/** Whole cents only: the backend stores two decimals. */
const money = (label: string) =>
  z
    .number(`Ingresá ${label} válido.`)
    .finite(`Ingresá ${label} válido.`)
    .min(0, `${label.charAt(0).toUpperCase()}${label.slice(1)} no puede ser negativo.`)
    .max(MENU_LIMITS.maxPrice, `${label.charAt(0).toUpperCase()}${label.slice(1)} es demasiado alto.`)
    .refine((value) => Math.abs(Math.round(value * 100) - value * 100) < 1e-6, "Usá como máximo dos decimales.");

const name = (max: number, what: string) =>
  z
    .string()
    .trim()
    .min(1, `Escribí el nombre ${what}.`)
    .max(max, `El nombre ${what} puede tener hasta ${max} caracteres.`);

export const menuIdSchema = id;

export const menuSectionSchema = z.object({ name: name(MENU_LIMITS.sectionName, "de la sección") });

export const menuCategorySchema = z.object({ name: name(MENU_LIMITS.categoryName, "de la categoría") });

const optionSchema = z.object({
  /** The existing option this edits; left out for a new one. */
  id: id.optional(),
  name: name(MENU_LIMITS.optionName, "de la opción"),
  priceDelta: money("el precio extra"),
  available: z.boolean().optional(),
});

const optionGroupSchema = z
  .object({
    /** The existing group this edits; left out for a new one. */
    id: id.optional(),
    name: name(MENU_LIMITS.groupName, "del grupo de opciones"),
    minSelect: z.number().int().min(0),
    maxSelect: z.number().int().min(1, "El cliente tiene que poder elegir al menos 1 opción."),
    options: z
      .array(optionSchema)
      .min(1, "Cada grupo necesita al menos una opción.")
      .max(MENU_LIMITS.optionsPerGroup, `Un grupo puede tener hasta ${MENU_LIMITS.optionsPerGroup} opciones.`),
  })
  .refine((group) => group.maxSelect >= group.minSelect, "El máximo no puede ser menor que el mínimo.")
  .refine((group) => group.maxSelect <= group.options.length, "No se pueden elegir más opciones de las que hay.");

export const menuItemSchema = z.object({
  name: name(MENU_LIMITS.itemName, "del plato"),
  description: z
    .string()
    .trim()
    .max(MENU_LIMITS.itemDescription, `La descripción puede tener hasta ${MENU_LIMITS.itemDescription} caracteres.`)
    .nullable()
    .transform((value) => value || null),
  price: money("el precio"),
  available: z.boolean(),
  optionGroups: z
    .array(optionGroupSchema)
    .max(MENU_LIMITS.groupsPerItem, `Un plato puede tener hasta ${MENU_LIMITS.groupsPerItem} grupos de opciones.`),
});

export type MenuItemInput = z.input<typeof menuItemSchema>;
