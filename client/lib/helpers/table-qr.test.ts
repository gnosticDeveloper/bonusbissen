import { describe, expect, test } from "bun:test";
import { countByTable, tableMenuUrl, tableQrFileName } from "./table-qr";

describe("tableMenuUrl", () => {
  test("opens the storefront menu with the table number the backend expects", () => {
    expect(tableMenuUrl("https://bonusbissen.com", "6f1c0e2a-1111-4222-8333-944445555666", 12)).toBe(
      "https://bonusbissen.com/s/6f1c0e2a-1111-4222-8333-944445555666/menu?table=12",
    );
  });

  test("encodes the storefront id instead of letting it change the path", () => {
    expect(tableMenuUrl("http://localhost:3000", "a/b?c", 1)).toBe("http://localhost:3000/s/a%2Fb%3Fc/menu?table=1");
  });
});

describe("tableQrFileName", () => {
  test("keeps only a safe slug of the name", () => {
    expect(tableQrFileName(7, "Terraza · Ventana")).toBe("mesa-7-terraza-ventana");
    expect(tableQrFileName(3, "Patio ñandú")).toBe("mesa-3-patio-nandu");
  });

  test("falls back to the number when the name has nothing usable", () => {
    expect(tableQrFileName(9, "¡¡¡")).toBe("mesa-9");
  });
});

describe("countByTable", () => {
  test("counts orders per table and skips takeaway orders", () => {
    expect(countByTable([{ tableNumber: 4 }, { tableNumber: 4 }, { tableNumber: null }, {}, { tableNumber: 12 }])).toEqual({ 4: 2, 12: 1 });
  });
});
