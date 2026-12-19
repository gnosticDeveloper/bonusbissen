import { describe, expect, test } from "bun:test";
import { draftToInput, emptyGroup, emptyOption, itemToDraft, parseMenuPrice, selectionRule, validateItemDraft, type ItemDraft } from "./menu";
import type { MenuItem } from "@/lib/types/menu";

describe("parseMenuPrice", () => {
  test("reads Argentine formats", () => {
    expect(parseMenuPrice("11200")).toBe(11200);
    expect(parseMenuPrice("11.200")).toBe(11200);
    expect(parseMenuPrice("$ 1.234.567,50")).toBe(1234567.5);
    expect(parseMenuPrice("12,5")).toBe(12.5);
    expect(parseMenuPrice("0")).toBe(0);
  });

  test("rejects anything that isn't a non-negative amount", () => {
    expect(parseMenuPrice("")).toBeNull();
    expect(parseMenuPrice("-5")).toBeNull();
    expect(parseMenuPrice("abc")).toBeNull();
    expect(parseMenuPrice("1,2,3")).toBeNull();
  });
});

describe("selectionRule", () => {
  test("says the rule in plain words", () => {
    expect(selectionRule(1, 1)).toBe("El cliente elige 1 opción");
    expect(selectionRule(0, 3)).toBe("Opcional: puede elegir hasta 3");
    expect(selectionRule(1, 3)).toBe("El cliente elige entre 1 y 3 opciones");
  });
});

const base = (): ItemDraft => ({ name: "Napolitana", categoryId: "c1", price: "11200", description: "", available: true, groups: [] });

describe("validateItemDraft", () => {
  test("accepts a valid item and builds the request", () => {
    const group = { ...emptyGroup(), name: "Tamaño" };
    group.options[0] = { ...group.options[0], name: "Grande", price: "3.000" };
    const draft = { ...base(), groups: [group] };
    expect(validateItemDraft(draft).valid).toBe(true);
    expect(draftToInput(draft).optionGroups[0]).toEqual({
      name: "Tamaño",
      minSelect: 1,
      maxSelect: 1,
      options: [{ name: "Grande", priceDelta: 3000, available: true }],
    });
  });

  test("mirrors the backend's limits", () => {
    const { errors, valid } = validateItemDraft({ ...base(), name: " ", price: "" });
    expect(valid).toBe(false);
    expect(errors.name).toBeDefined();
    expect(errors.price).toBeDefined();
  });

  test("max must be >= min and <= the number of options", () => {
    const group = { ...emptyGroup(), name: "Extras", min: 2, max: 1 };
    group.options[0] = { ...group.options[0], name: "Huevo" };
    const lowMax = validateItemDraft({ ...base(), groups: [group] });
    expect(lowMax.errors.byGroup[group.key]?.rule).toBeDefined();

    const tooMany = { ...group, min: 0, max: 2 };
    expect(validateItemDraft({ ...base(), groups: [tooMany] }).errors.byGroup[group.key]?.rule).toBeDefined();
  });
});

describe("draftToInput ids", () => {
  const item: MenuItem = {
    id: "11111111-1111-4111-8111-111111111111",
    name: "Hamburguesa",
    description: null,
    price: 9000,
    available: true,
    position: 0,
    optionGroups: [
      {
        id: "22222222-2222-4222-8222-222222222222",
        name: "Tamaño",
        minSelect: 1,
        maxSelect: 1,
        position: 0,
        options: [{ id: "33333333-3333-4333-8333-333333333333", name: "Doble", priceDelta: 2000, available: false, position: 0 }],
      },
    ],
  };

  test("an edit sends back the saved ids, so the backend keeps them (and carts holding them)", () => {
    const draft = itemToDraft(item, "c1");
    draft.groups[0].options[0].name = "Doble carne";
    draft.groups[0].options.push({ ...emptyOption(), name: "Triple" });
    const group = draftToInput(draft).optionGroups[0];
    expect(group.id).toBe("22222222-2222-4222-8222-222222222222");
    expect(group.options[0]).toEqual({ id: "33333333-3333-4333-8333-333333333333", name: "Doble carne", priceDelta: 2000, available: false });
    expect("id" in group.options[1]).toBe(false);
  });

  test("new groups go without an id", () => {
    const group = { ...emptyGroup(), name: "Extras" };
    group.options[0] = { ...group.options[0], name: "Queso" };
    expect("id" in draftToInput({ ...itemToDraft(item, "c1"), groups: [group] }).optionGroups[0]).toBe(false);
  });
});
