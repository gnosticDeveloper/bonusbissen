package studio.gnosticdeveloper.bonusbissen.merchant;

/** An order inside a batch that could not be understood; reported on its own, it doesn't fail the batch. */
public record InvalidEvent(String externalOrderId, String reason) implements PaymentEvent {}
