package studio.gnosticdeveloper.bonusbissen.order;

public enum OrderStatus {
    /** Created, waiting for the customer to pay at Mercado Pago. */
    PENDING_PAYMENT,
    /** Paid, waiting for a staff member to acknowledge it. */
    PENDING,
    /** A staff member acknowledged the paid order. */
    CONFIRMED,
    /** Never paid within its time window. A payment that still arrives later moves it to PENDING. */
    EXPIRED,
    REFUNDED;

    /** Money was received and, unless refunded, is still held for this order. */
    public boolean isPaidAndActive() {
        return this == PENDING || this == CONFIRMED;
    }

    /** Money was received at some point, whether or not it was refunded since. */
    public boolean wasPaid() {
        return isPaidAndActive() || this == REFUNDED;
    }
}
