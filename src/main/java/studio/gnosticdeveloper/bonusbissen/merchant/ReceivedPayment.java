package studio.gnosticdeveloper.bonusbissen.merchant;

import java.util.List;
import java.util.UUID;

/**
 * An authenticated notification: which integration it belongs to, how fast it may call, and the
 * payment events it describes. A single-order body gives one event and {@code batch == false}; a batch
 * gives the events it carried up to the cap, with {@code ignored} counting those beyond it.
 */
public record ReceivedPayment(UUID integrationId, int rateLimitPerMinute, boolean batch, List<PaymentEvent> events, int ignored) {}
