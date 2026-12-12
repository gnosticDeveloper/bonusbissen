/**
 * The digital menu of one storefront, as `MenuController` returns it (`MenuResponse` and its nested records).
 * Hierarchy: storefront → sections → categories → items → option groups → options. Siblings come
 * ordered by `position`; deleting a level removes everything below it.
 *
 * Money fields are Java `BigDecimal`s serialized as JSON numbers.
 */

export interface MenuOption {
  id: string;
  name: string;
  /** Added to the item's price when the customer picks it. `>= 0`. */
  priceDelta: number;
  available: boolean;
  position: number;
}

export interface MenuOptionGroup {
  id: string;
  name: string;
  /** `0` = optional, `>= 1` = the customer must pick at least that many. */
  minSelect: number;
  /** At most this many picks; `>= 1`, `>= minSelect` and `<= options.length`. */
  maxSelect: number;
  position: number;
  options: MenuOption[];
}

export interface MenuItem {
  id: string;
  name: string;
  description: string | null;
  price: number;
  available: boolean;
  position: number;
  optionGroups: MenuOptionGroup[];
}

export interface MenuCategory {
  id: string;
  name: string;
  position: number;
  items: MenuItem[];
}

export interface MenuSection {
  id: string;
  name: string;
  position: number;
  categories: MenuCategory[];
}

/** `GET /storefronts/{storefrontId}/menu`. The public view leaves out whatever is unavailable. */
export interface Menu {
  storefrontId: string;
  sections: MenuSection[];
}

/* ---------- requests ---------- */

/** `MenuSectionRequest`. `position` left out: a new section goes last, an existing one keeps its place. */
export interface MenuSectionRequest {
  name: string;
  position?: number;
}

/** `MenuCategoryRequest`. There is no parent field: a category can't move to another section. */
export interface MenuCategoryRequest {
  name: string;
  position?: number;
}

/** `MenuOptionRequest`. A missing `priceDelta` is saved as 0; a missing `available` as `true`. */
export interface MenuOptionRequest {
  name: string;
  priceDelta?: number;
  available?: boolean;
}

/** `MenuOptionGroupRequest`. The backend checks `minSelect <= maxSelect <= options.length` and `maxSelect >= 1`. */
export interface MenuOptionGroupRequest {
  name: string;
  minSelect: number;
  maxSelect: number;
  options: MenuOptionRequest[];
}

/**
 * `MenuItemRequest`. On update, `optionGroups` replaces the existing groups wholesale (`undefined`
 * leaves them untouched, `[]` clears them), so option ids are not stable across edits.
 * There is no category field: an item can't move to another category.
 */
export interface MenuItemRequest {
  name: string;
  description?: string | null;
  price: number;
  available?: boolean;
  position?: number;
  optionGroups?: MenuOptionGroupRequest[];
}

/** `MenuAvailabilityRequest`. */
export interface MenuAvailabilityRequest {
  available: boolean;
}

/** `MenuCopyRequest`: copies `sourceStorefrontId`'s menu into the (empty) storefront in the path. */
export interface MenuCopyRequest {
  sourceStorefrontId: string;
}
