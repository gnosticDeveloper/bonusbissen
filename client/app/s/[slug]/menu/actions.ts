"use server";

import { cache } from "react";
import { z } from "zod";
import { parseOrError } from "@/lib/action-helpers";
import { optionalCustomerRequest, publicRequest, type ActionResult } from "@/lib/api";
import type { Business } from "@/lib/types/business";
import type { Menu } from "@/lib/types/menu";
import type { CheckoutResponse, CreateOrderRequest, OrderStatusResponse } from "@/lib/types/order";
import { checkoutResponseSchema, createOrderSchema, idempotencyKeySchema, orderStatusResponseSchema } from "@/schemas/order";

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
 * - The customer token goes only when a valid session exists (`optionalCustomerRequest`): the
 *   order is then linked to their account. Guests go without one; this never redirects to sign-in.
 * - The backend re-validates everything: availability, option rules, opening hours, prices, and
 *   that a table number is only sent to a physical storefront.
 * - `idempotencyKey` is the caller's key for this attempt. The backend refuses a repeated key with
 *   409 and never returns the earlier checkout, so a retry after a lost response can't create a
 *   second order, but it can't recover the first one either.
 * - A result without `status` means no HTTP response arrived: the order may or may not exist.
 */
export async function createCheckout(input: CreateOrderRequest, idempotencyKey: string): Promise<ActionResult<CheckoutResponse>> {
  const order = parseOrError(createOrderSchema, input);
  if (!order.ok) return order;
  const key = parseOrError(idempotencyKeySchema, idempotencyKey);
  if (!key.ok) return key;

  const result = await optionalCustomerRequest<unknown>(`/discover/${order.data.storefrontId}/orders`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Idempotency-Key": key.data },
    body: JSON.stringify(order.data),
  });
  if (!result.ok) {
    if (result.status === undefined) {
      return { ok: false, error: "No recibimos respuesta del local. Antes de volver a intentar, esperá un momento: puede que tu pedido se haya creado." };
    }
    return result;
  }
  const checkout = checkoutResponseSchema.safeParse(result.data);
  if (!checkout.success) return { ok: false, status: 502, error: "No pudimos abrir el pago. Probá de nuevo en un momento." };
  return { ok: true, data: checkout.data };
}

const orderIdSchema = z.uuid("No encontramos este pedido.");

/** The order's status, for the page Mercado Pago returns to (`?order=`). The random id is the only credential. */
export async function getOrderStatus(orderId: string): Promise<ActionResult<OrderStatusResponse>> {
  const id = parseOrError(orderIdSchema, orderId);
  if (!id.ok) return id;
  const result = await publicRequest<unknown>(`/discover/orders/${id.data}`);
  if (!result.ok) return result;
  const status = orderStatusResponseSchema.safeParse(result.data);
  if (!status.success) return { ok: false, error: "No pudimos leer el estado del pedido." };
  return { ok: true, data: status.data };
}
