package studio.gnosticdeveloper.bonusbissen.merchant;

import java.util.List;

/**
 * The answer to a batch: one result per order that was processed, in request order. {@code ignored}
 * counts orders past the batch cap that were not looked at at all -- the sender should resend them.
 */
public record BatchResponse(List<Result> results, int processed, int ignored) {

    /** {@code error} is set only for REJECTED orders; {@code event} is "paid" or "refund". */
    public record Result(String orderId, String event, String status, int points, String error) {}
}
