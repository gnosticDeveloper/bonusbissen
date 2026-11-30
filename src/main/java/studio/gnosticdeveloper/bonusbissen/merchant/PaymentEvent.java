package studio.gnosticdeveloper.bonusbissen.merchant;

/** What a payment source tells us about an order: it was paid, or (part of) it was refunded. */
public sealed interface PaymentEvent permits PaidOrder, RefundedOrder {

    /** The sender's own id for the order -- what a refund finds the original purchase by. */
    String externalOrderId();
}
