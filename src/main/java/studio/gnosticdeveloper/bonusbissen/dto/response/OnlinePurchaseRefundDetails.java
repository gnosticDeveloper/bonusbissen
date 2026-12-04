package studio.gnosticdeveloper.bonusbissen.dto.response;

/** {@code points} is how many were taken back (positive). */
public record OnlinePurchaseRefundDetails(
    int points,
    PointProgramSummary program,
    String orderId,
    String amount,
    String currency
) implements TraceabilityDetails {}
