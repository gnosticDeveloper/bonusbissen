import { describe, expect, test } from "bun:test";
import { checkoutResponseSchema, createOrderSchema, orderStatusResponseSchema, parseTableParam } from "./order";

const ORDER_ID = "0b6f7a52-3c1d-4e8f-9a0b-1c2d3e4f5a6b";
const STOREFRONT_ID = "6f1c0e2a-1111-4222-8333-944445555666";

describe("parseTableParam", () => {
  test("accepts the plain numbers a table QR carries", () => {
    expect(parseTableParam("1")).toBe(1);
    expect(parseTableParam("12")).toBe(12);
    expect(parseTableParam("999")).toBe(999);
  });

  test("ignores anything else instead of guessing a table", () => {
    for (const raw of ["0", "1000", "-3", "12.0", "1e2", " 12", "12abc", "", "0x10"]) expect(parseTableParam(raw)).toBeNull();
    expect(parseTableParam(["12", "13"])).toBeNull();
    expect(parseTableParam(undefined)).toBeNull();
  });
});

describe("createOrderSchema", () => {
  const order = { storefrontId: STOREFRONT_ID, lines: [{ itemId: ORDER_ID, optionIds: [], quantity: 1 }] };

  test("a table number is optional and range-checked", () => {
    expect(createOrderSchema.safeParse(order).success).toBe(true);
    expect(createOrderSchema.safeParse({ ...order, tableNumber: 12 }).success).toBe(true);
    expect(createOrderSchema.safeParse({ ...order, tableNumber: 0 }).success).toBe(false);
    expect(createOrderSchema.safeParse({ ...order, tableNumber: 1000 }).success).toBe(false);
  });
});

describe("checkoutResponseSchema", () => {
  test("only an https checkout is followed", () => {
    expect(checkoutResponseSchema.safeParse({ orderId: ORDER_ID, checkoutUrl: "https://www.mercadopago.com.ar/checkout/v1/redirect?x=1" }).success).toBe(true);
    expect(checkoutResponseSchema.safeParse({ orderId: ORDER_ID, checkoutUrl: "http://www.mercadopago.com.ar/checkout" }).success).toBe(false);
    expect(checkoutResponseSchema.safeParse({ orderId: ORDER_ID, checkoutUrl: "javascript:alert(1)" }).success).toBe(false);
  });
});

describe("orderStatusResponseSchema", () => {
  test("reads the backend's status, with the total as a number or as text", () => {
    const base = { orderId: ORDER_ID, storefrontId: STOREFRONT_ID, tableNumber: null, status: "PENDING" };
    expect(orderStatusResponseSchema.parse({ ...base, total: 12500.5 }).total).toBe(12500.5);
    expect(orderStatusResponseSchema.parse({ ...base, total: "12500.50" }).total).toBe(12500.5);
    expect(orderStatusResponseSchema.safeParse({ ...base, status: "PAID", total: 1 }).success).toBe(false);
  });
});
