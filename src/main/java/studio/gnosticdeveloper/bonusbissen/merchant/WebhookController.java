package studio.gnosticdeveloper.bonusbissen.merchant;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import studio.gnosticdeveloper.bonusbissen.exception.BadRequestException;
import studio.gnosticdeveloper.bonusbissen.exception.SubscriptionLapsedException;

/**
 * Single inbound door for "an order was paid / refunded" notifications, whatever the payment source:
 * {@code POST /webhooks/{source}} is dispatched to the {@link PaymentEventSource} with that key.
 * Unauthenticated at the Spring Security layer (permitted in SecurityConfig) -- each source
 * authenticates its own sender. Unknown sources and unauthenticated senders both get a bare
 * 401, so the response doesn't reveal which sources or keys exist. Mercado Pago's subscription
 * billing webhook is a different flow with its own controller and takes precedence on its path.
 */
@RestController
@RequestMapping("/webhooks/{source}")
public class WebhookController {

    private static final Logger log = LoggerFactory.getLogger(WebhookController.class);

    private final Map<String, PaymentEventSource> sources;
    private final OnlinePurchaseService purchaseService;
    private final IntegrationRateLimiter rateLimiter;

    public WebhookController(List<PaymentEventSource> sources, OnlinePurchaseService purchaseService, IntegrationRateLimiter rateLimiter) {
        this.rateLimiter = rateLimiter;
        this.sources = sources.stream().collect(Collectors.toMap(PaymentEventSource::key, Function.identity()));
        this.purchaseService = purchaseService;
    }

    @PostMapping
    public ResponseEntity<?> receive(
        @PathVariable String source,
        @RequestBody(required = false) String rawBody,
        @RequestHeader HttpHeaders headers
    ) {
        PaymentEventSource eventSource = sources.get(source);
        if (eventSource == null) {
            log.warn("Webhook for unknown source '{}'", source);
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }

        Optional<ReceivedPayment> payment;
        try {
            payment = eventSource.receive(new RawWebhook(rawBody, headers));
        } catch (WebhookRejectedException e) {
            log.warn("Rejected {} webhook: {}", source, e.getMessage());
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
        if (payment.isEmpty()) {
            return ResponseEntity.ok(new PurchaseResponse(PurchaseResponse.IGNORED, 0));
        }

        ReceivedPayment received = payment.get();
        long retryAfter = rateLimiter.tryAcquire(received.integrationId(), received.rateLimitPerMinute(), received.events().size());
        if (retryAfter > 0) {
            log.warn("{} webhook (integration={}) over its rate limit of {}/min; retry in {}s", source, received.integrationId(), received.rateLimitPerMinute(), retryAfter);
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                .header(HttpHeaders.RETRY_AFTER, String.valueOf(retryAfter))
                .body(new PurchaseResponse(PurchaseResponse.RATE_LIMITED, 0));
        }

        if (received.batch()) {
            // Each order runs in its own transaction (this method isn't transactional), so one bad
            // order never undoes or blocks the rest, and a retried batch is safe: every order is idempotent.
            List<BatchResponse.Result> results = received.events().stream().map(event -> process(received.integrationId(), event)).toList();
            log.info("{} webhook batch (integration={}) -> {} processed, {} ignored", source, received.integrationId(), results.size(), received.ignored());
            return ResponseEntity.ok(new BatchResponse(results, results.size(), received.ignored()));
        }

        PaymentEvent event = received.events().getFirst();
        PurchaseResponse response = switch (event) {
            case PaidOrder paid -> purchaseService.credit(received.integrationId(), paid);
            case RefundedOrder refund -> purchaseService.refund(received.integrationId(), refund);
            case InvalidEvent invalid -> throw new IllegalStateException("A single-order webhook cannot be an invalid event.");
        };
        log.info("{} webhook (integration={}, order={}) -> {}", source, received.integrationId(), event.externalOrderId(), response.status());
        if (PurchaseResponse.UNKNOWN_ORDER.equals(response.status())) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(response);
        }
        return ResponseEntity.ok(response);
    }

    private BatchResponse.Result process(UUID integrationId, PaymentEvent event) {
        try {
            return switch (event) {
                case PaidOrder paid -> result(event, "paid", purchaseService.credit(integrationId, paid));
                case RefundedOrder refund -> result(event, "refund", purchaseService.refund(integrationId, refund));
                case InvalidEvent invalid -> new BatchResponse.Result(invalid.externalOrderId(), null, PurchaseResponse.REJECTED, 0, invalid.reason());
            };
        } catch (BadRequestException e) {
            return new BatchResponse.Result(event.externalOrderId(), eventName(event), PurchaseResponse.REJECTED, 0, e.getPublicMessage());
        } catch (SubscriptionLapsedException e) {
            return new BatchResponse.Result(event.externalOrderId(), eventName(event), PurchaseResponse.REJECTED, 0, e.getPublicMessage());
        }
    }

    private static BatchResponse.Result result(PaymentEvent event, String name, PurchaseResponse response) {
        return new BatchResponse.Result(event.externalOrderId(), name, response.status(), response.points(), null);
    }

    private static String eventName(PaymentEvent event) {
        return event instanceof RefundedOrder ? "refund" : "paid";
    }
}
