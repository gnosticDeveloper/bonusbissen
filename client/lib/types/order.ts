/**
 * Guest-or-member ordering from the public digital menu.
 *
 * PROPOSED CONTRACT: the backend has no order or checkout endpoint yet. These shapes are what
 * the frontend sends and expects; the backend team owns the final DTOs and should update this
 * file to match them. The client never sends prices: the backend prices every line from the ids
 * (current menu, availability, option rules) and creates the Mercado Pago preference itself.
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
 * Sent with the customer's token when someone is signed in (so the order can earn points) and
 * without one for guests. Neither case may require signing in.
 */
export interface CreateOrderRequest {
  storefrontId: string;
  lines: OrderLineRequest[];
}

/** Where to send the customer to pay: the Mercado Pago preference's `init_point`. */
export interface CheckoutResponse {
  orderId: string;
  checkoutUrl: string;
}

/** Frontend limits until the backend publishes its own (mirror them here when it does). */
export const ORDER_LIMITS = {
  maxQuantity: 99,
  noteLength: 200,
  maxLines: 50,
} as const;
