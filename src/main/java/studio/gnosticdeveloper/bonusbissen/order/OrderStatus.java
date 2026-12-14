package studio.gnosticdeveloper.bonusbissen.order;

public enum OrderStatus {
    /** Created, waiting for the customer to pay at Mercado Pago. */
    PENDING_PAYMENT,
    PAID,
    /** Never paid within its time window. A payment that still arrives later marks it PAID. */
    EXPIRED,
    REFUNDED
}
