import { describe, expect, test } from "bun:test";
import { draftToInput, emptyGroup, parseMenuPrice, selectionRule, validateItemDraft, type ItemDraft } from "./menu";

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
