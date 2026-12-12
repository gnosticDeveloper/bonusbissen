"use server";

import { cache } from "react";
import { z } from "zod";
import { parseOrError } from "@/lib/action-helpers";
import { publicRequest, type ActionResult } from "@/lib/api";
import type { Business } from "@/lib/types/business";
import type { Menu } from "@/lib/types/menu";
import type { CheckoutResponse, CreateOrderRequest } from "@/lib/types/order";
import { createOrderSchema } from "@/schemas/order";

/*
 * The digital menu is public: guests order without an account, so nothing here may require or
 * redirect to sign-in. Reads use the public discover endpoints.
 */

const storefrontIdSchema = z.uuid("No encontramos este local.");

/** The storefront's menu as customers see it: sold-out items and options already left out. */
export const getPublicMenu = cache(async (storefrontId: string): Promise<ActionResult<Menu>> => {
  const id = parseOrError(storefrontIdSchema, storefrontId);
  if (!id.ok) return id;
  return publicRequest<Menu>(`/discover/${id.data}/menu`);
});

/**
 * Name, color, logo and opening status (`openStatus`, computed by the backend with holidays
 * and special dates) for the menu header and the "closed" check. Request-cached: the layout
 * and the page both read it.
 */
export const getMenuStorefront = cache(async (storefrontId: string): Promise<ActionResult<Business>> => {
  const id = parseOrError(storefrontIdSchema, storefrontId);
  if (!id.ok) return id;
  return publicRequest<Business>(`/discover/${id.data}/business`);
});

/**
 * Creates the order and its Mercado Pago checkout, returning where to send the customer to pay.
 *
 * NOT IMPLEMENTED: the backend has no order/checkout endpoint yet (owned by another team
 * member). When it exists:
 *  - send the customer token when a valid session exists (`optionalCustomerRequest`), so a
 *    signed-in customer earns points; guests go without one. Never redirect to sign-in.
 *  - the backend re-validates everything: availability, option rules, opening hours, prices.
 *  - a request without an HTTP response may still have created the order: don't retry blindly.
 *  - update `CreateOrderRequest` / `CheckoutResponse` in lib/types/order.ts to the real DTOs.
 */
export async function createCheckout(input: CreateOrderRequest): Promise<ActionResult<CheckoutResponse>> {
  const order = parseOrError(createOrderSchema, input);
  if (!order.ok) return order;

  return { ok: false, status: 501, error: "Los pedidos online todavía no están disponibles en este local." };
}
