/**
 * Guest-or-member ordering from the public digital menu. Mirrors the backend's `OrderRequest`,
 * `CheckoutResponse` and `OrderStatusResponse` (`POST /discover/{storefrontId}/orders`,
 * `GET /discover/orders/{orderId}`). The client never sends prices: the backend prices every line
 * from the ids (current menu, availability, option rules) and creates the Mercado Pago checkout.
 */

/** One cart line. `optionIds` are the chosen options across all of the item's groups. */
export interface OrderLineRequest {
  itemId: string;
  optionIds: string[];
  /** 1…`ORDER_LIMITS.maxQuantity`. */
  quantity: number;
  /** Free text for the kitchen ("sin cebolla"). Omitted when empty. */
  note?: string;
}

/**
 * Sent with the customer's token when someone is signed in (the order is then linked to their
 * account) and without one for guests. Neither case may require signing in.
 */
export interface CreateOrderRequest {
  /** Must match the storefront in the URL. */
  storefrontId: string;
  /** From the table QR (`?table=N`); physical storefronts only. Omitted for takeaway. */
  tableNumber?: number;
  lines: OrderLineRequest[];
}

/** Where to send the customer to pay: always an https Mercado Pago URL. */
export interface CheckoutResponse {
  orderId: string;
  checkoutUrl: string;
}

/**
 * PENDING_PAYMENT: waiting for the customer to pay. PENDING: paid, waiting for staff.
 * CONFIRMED: staff acknowledged it. EXPIRED: never paid in time. REFUNDED: the money was returned.
 */
export type OrderStatus = "PENDING_PAYMENT" | "PENDING" | "CONFIRMED" | "EXPIRED" | "REFUNDED";

/** What anyone holding the (random) order id may learn about it. */
export interface OrderStatusResponse {
  orderId: string;
  storefrontId: string;
  tableNumber: number | null;
  status: OrderStatus;
  total: number;
}

/** Mirrors the backend's `OrderRequest` limits. */
export const ORDER_LIMITS = {
  maxQuantity: 99,
  noteLength: 200,
  maxLines: 50,
  minTable: 1,
  maxTable: 999,
} as const;
