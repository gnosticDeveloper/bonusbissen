package studio.gnosticdeveloper.bonusbissen.order;

import java.util.UUID;

/** Where to send the customer to pay. */
public record CheckoutResponse(UUID orderId, String checkoutUrl) {}
