import { describe, expect, test } from "bun:test";
import type { OpenStatus } from "@/lib/types/business";
import type { Menu, MenuItem, MenuOptionGroup } from "@/lib/types/menu";
import {
  addLine,
  buildLine,
  cartCount,
  cartTotal,
  filterMenu,
  groupRuleLabel,
  missingGroups,
  newIdempotencyKey,
  orderingClosed,
  reconcileCart,
  toggleOption,
  toOrderRequest,
  unitPrice,
} from "./menu-order";

const option = (id: string, name: string, priceDelta = 0) => ({ id, name, priceDelta, available: true, position: 0 });

const size: MenuOptionGroup = {
  id: "g-size",
  name: "Tamaño",
  minSelect: 1,
  maxSelect: 1,
  position: 0,
  options: [option("o-small", "Chico"), option("o-big", "Grande", 1500)],
};

const extras: MenuOptionGroup = {
  id: "g-extras",
  name: "Extras",
  minSelect: 0,
  maxSelect: 2,
  position: 1,
  options: [option("o-cheese", "Queso", 800), option("o-bacon", "Panceta", 1200), option("o-egg", "Huevo", 600)],
};

const burger: MenuItem = {
  id: "i-burger",
  name: "Hamburguesa",
  description: "Con papas",
  price: 9000,
  available: true,
  position: 0,
  optionGroups: [size, extras],
};

const coffee: MenuItem = { id: "i-coffee", name: "Café con leche", description: null, price: 2500.5, available: true, position: 1, optionGroups: [] };

const menu: Menu = {
  storefrontId: "sf",
  sections: [
    {
      id: "s-food",
      name: "Comidas",
      position: 0,
      categories: [{ id: "c-burgers", name: "Hamburguesas", position: 0, items: [burger] }],
    },
    {
      id: "s-drinks",
      name: "Bebidas",
      position: 1,
      categories: [{ id: "c-hot", name: "Calientes", position: 0, items: [coffee] }],
    },
  ],
};

describe("filterMenu", () => {
  test("matches ignoring accents and case, and drops empty levels", () => {
    const result = filterMenu(menu, "CAFE");
    expect(result.sections.map((s) => s.id)).toEqual(["s-drinks"]);
    expect(result.sections[0].categories[0].items.map((i) => i.id)).toEqual(["i-coffee"]);
  });

  test("a category or section name lists everything in it", () => {
    expect(filterMenu(menu, "bebidas").sections[0].categories[0].items).toHaveLength(1);
    expect(filterMenu(menu, "hamburguesas papas").sections[0].categories[0].items[0].id).toBe("i-burger");
  });

  test("every word has to match; an empty query returns the menu", () => {
    expect(filterMenu(menu, "cafe papas").sections).toHaveLength(0);
    expect(filterMenu(menu, "   ")).toBe(menu);
  });
});

describe("option selection", () => {
  test("single choice replaces the pick, and a required one can't be cleared", () => {
    expect(toggleOption(size, [], "o-small")).toEqual(["o-small"]);
    expect(toggleOption(size, ["o-small"], "o-big")).toEqual(["o-big"]);
    expect(toggleOption(size, ["o-big"], "o-big")).toEqual(["o-big"]);
  });

  test("an optional single choice clears when tapped again", () => {
    const optional = { ...size, minSelect: 0 };
    expect(toggleOption(optional, ["o-big"], "o-big")).toEqual([]);
  });

  test("multiple choice toggles and stops at maxSelect", () => {
    expect(toggleOption(extras, ["o-cheese"], "o-bacon")).toEqual(["o-cheese", "o-bacon"]);
    expect(toggleOption(extras, ["o-cheese", "o-bacon"], "o-egg")).toEqual(["o-cheese", "o-bacon"]);
    expect(toggleOption(extras, ["o-cheese", "o-bacon"], "o-cheese")).toEqual(["o-bacon"]);
  });

  test("only required groups without enough picks are missing", () => {
    expect(missingGroups(burger, {}).map((g) => g.id)).toEqual(["g-size"]);
    expect(missingGroups(burger, { "g-size": ["o-small"] })).toEqual([]);
  });

  test("rule labels", () => {
    expect(groupRuleLabel(size)).toBe("Obligatorio · elegí 1");
    expect(groupRuleLabel(extras)).toBe("Opcional · hasta 2");
    expect(groupRuleLabel({ ...extras, minSelect: 1 })).toBe("Obligatorio · elegí 1 a 2");
  });
});

describe("prices and lines", () => {
  const selection = { "g-size": ["o-big"], "g-extras": ["o-cheese", "o-bacon"] };

  test("unit price adds every chosen surcharge", () => {
    expect(unitPrice(burger, selection)).toBe(9000 + 1500 + 800 + 1200);
  });

  test("equal lines merge regardless of pick order and note spacing", () => {
    const a = buildLine(burger, selection, 1, "sin cebolla");
    const b = buildLine(burger, { "g-size": ["o-big"], "g-extras": ["o-bacon", "o-cheese"] }, 2, "  Sin cebolla ");
    const lines = addLine([a], b);
    expect(lines).toHaveLength(1);
    expect(lines[0].quantity).toBe(3);
  });

  test("a different note is a different line", () => {
    const lines = addLine([buildLine(burger, selection, 1, "")], buildLine(burger, selection, 1, "bien cocida"));
    expect(lines).toHaveLength(2);
  });

  test("totals are rounded to cents", () => {
    const lines = [buildLine(burger, selection, 2, ""), buildLine(coffee, {}, 3, "")];
    expect(cartCount(lines)).toBe(5);
    expect(cartTotal(lines)).toBe(2 * 12500 + 3 * 2500.5);
  });

  test("quantity is clamped", () => {
    expect(buildLine(coffee, {}, 0, "").quantity).toBe(1);
    expect(buildLine(coffee, {}, 500, "").quantity).toBe(99);
  });

  test("the order request carries ids and quantities, never prices", () => {
    const request = toOrderRequest("sf", [buildLine(burger, selection, 2, "sin sal"), buildLine(coffee, {}, 1, "")]);
    expect(request).toEqual({
      storefrontId: "sf",
      lines: [
        { itemId: "i-burger", optionIds: ["o-big", "o-cheese", "o-bacon"], quantity: 2, note: "sin sal" },
        { itemId: "i-coffee", optionIds: [], quantity: 1 },
      ],
    });
  });

  test("idempotency keys are v4 UUIDs the backend accepts, also without crypto.randomUUID", () => {
    const original = crypto.randomUUID;
    const v4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
    try {
      // @ts-expect-error simulating a non-secure context, where randomUUID is missing
      crypto.randomUUID = undefined;
      const keys = new Set(Array.from({ length: 50 }, () => newIdempotencyKey()));
      expect(keys.size).toBe(50);
      for (const key of keys) expect(key).toMatch(v4);
    } finally {
      crypto.randomUUID = original;
    }
    expect(newIdempotencyKey()).toMatch(v4);
  });

  test("the table number goes only when the order comes from a table", () => {
    const lines = [buildLine(coffee, {}, 1, "")];
    expect(toOrderRequest("sf", lines, 12).tableNumber).toBe(12);
    expect("tableNumber" in toOrderRequest("sf", lines, null)).toBe(false);
    expect("tableNumber" in toOrderRequest("sf", lines)).toBe(false);
  });
});

describe("reconcileCart", () => {
  const line = buildLine(burger, { "g-size": ["o-small"], "g-extras": ["o-egg"] }, 2, "");

  test("keeps valid lines and refreshes their prices", () => {
    const repriced: Menu = {
      ...menu,
      sections: [{ ...menu.sections[0], categories: [{ ...menu.sections[0].categories[0], items: [{ ...burger, price: 10000 }] }] }],
    };
    const result = reconcileCart([line], repriced);
    expect(result.removed).toEqual([]);
    expect(result.changed).toBe(true);
    expect(result.lines[0].basePrice).toBe(10000);
  });

  test("drops lines whose item or option is gone", () => {
    const withoutEgg: Menu = {
      ...menu,
      sections: [
        {
          ...menu.sections[0],
          categories: [{ ...menu.sections[0].categories[0], items: [{ ...burger, optionGroups: [size, { ...extras, options: extras.options.slice(0, 2) }] }] }],
        },
      ],
    };
    expect(reconcileCart([line], withoutEgg).removed).toEqual(["Hamburguesa"]);
    expect(reconcileCart([line], { ...menu, sections: [] }).lines).toEqual([]);
  });

  test("drops lines that no longer meet a group's rules", () => {
    const newRequired: MenuOptionGroup = { id: "g-bread", name: "Pan", minSelect: 1, maxSelect: 1, position: 2, options: [option("o-bun", "Brioche")] };
    const stricter: Menu = {
      ...menu,
      sections: [{ ...menu.sections[0], categories: [{ ...menu.sections[0].categories[0], items: [{ ...burger, optionGroups: [size, extras, newRequired] }] }] }],
    };
    expect(reconcileCart([line], stricter).removed).toEqual(["Hamburguesa"]);
  });

  test("an unchanged cart reports no change", () => {
    const result = reconcileCart([line], menu);
    expect(result.changed).toBe(false);
    expect(result.lines).toEqual([line]);
  });
});

describe("orderingClosed", () => {
  const status = (state: OpenStatus["state"], extra: Partial<OpenStatus> = {}): OpenStatus => ({
    state,
    closesAt: null,
    nextOpensAt: null,
    today: { date: "2026-12-12", kind: "REGULAR", holidayName: null, hours: [] },
    ...extra,
  });

  test("blocks a closed storefront and lets an open or schedule-less one order", () => {
    expect(orderingClosed(status("CLOSED"), null)).toBe(true);
    expect(orderingClosed(status("OPEN"), null)).toBe(false);
    expect(orderingClosed(status("UNKNOWN", { today: null }), null)).toBe(false);
  });

  test("follows the clock past the closing time", () => {
    const closesAt = "2026-12-12T20:00:00-03:00";
    expect(orderingClosed(status("OPEN", { closesAt }), Date.parse("2026-12-12T19:59:00-03:00"))).toBe(false);
    expect(orderingClosed(status("OPEN", { closesAt }), Date.parse("2026-12-12T20:00:00-03:00"))).toBe(true);
  });
});
