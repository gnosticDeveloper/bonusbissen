package studio.gnosticdeveloper.bonusbissen.merchant;

/**
 * CREDITED: points were added now. DUPLICATE: this order was already credited, same points
 * echoed back. UNMATCHED: no BonusBissen account for the identifier -- nothing was recorded, so
 * the merchant may resend the same order once the shopper has an account. IGNORED: an authentic
 * notification with nothing to credit. REFUNDED: points were taken back now (possibly 0, e.g. the
 * purchase earned none). UNKNOWN_ORDER: a refund for an order we have no purchase of -- nothing was
 * recorded and it answers 404, so a sender that retries can try again once the purchase arrives.
 */
public record PurchaseResponse(String status, int points) {
    public static final String CREDITED = "CREDITED";
    public static final String DUPLICATE = "DUPLICATE";
    public static final String UNMATCHED = "UNMATCHED";
    public static final String IGNORED = "IGNORED";
    public static final String REFUNDED = "REFUNDED";
    public static final String UNKNOWN_ORDER = "UNKNOWN_ORDER";
    public static final String RATE_LIMITED = "RATE_LIMITED";
    public static final String REJECTED = "REJECTED";
}
