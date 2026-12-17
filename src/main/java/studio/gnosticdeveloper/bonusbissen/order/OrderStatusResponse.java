package studio.gnosticdeveloper.bonusbissen.order;

import java.math.BigDecimal;
import java.util.UUID;

/** What anyone holding the order id may learn: whether it was paid. */
public record OrderStatusResponse(UUID orderId, UUID storefrontId, Integer tableNumber, OrderStatus status, BigDecimal total) {}
