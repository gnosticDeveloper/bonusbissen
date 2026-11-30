package studio.gnosticdeveloper.bonusbissen.merchant;

import java.math.BigDecimal;

/**
 * A refund of an order we already credited. The shopper isn't named: the purchase says who earned
 * the points. {@code amount} null means the whole order (what's left of it); {@code refundId} is the
 * sender's optional id for this refund, which makes a retried partial refund a no-op.
 */
public record RefundedOrder(String externalOrderId, String refundId, BigDecimal amount, String currency) implements PaymentEvent {}
