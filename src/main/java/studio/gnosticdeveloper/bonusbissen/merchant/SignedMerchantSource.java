package studio.gnosticdeveloper.bonusbissen.merchant;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import org.springframework.stereotype.Component;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import studio.gnosticdeveloper.bonusbissen.exception.BadRequestException;

/**
 * A third-party business's own server notifying us of a paid order. Authenticated by
 * {@code X-BB-Signature} = hex HMAC-SHA256(secret, timestamp + "." + rawBody), with the
 * integration found by {@code X-BB-Key-Id}. The body says whether the order was paid or refunded. Unknown key, revoked key, stale timestamp and bad
 * signature are indistinguishable to the caller.
 */
@Component
public class SignedMerchantSource implements PaymentEventSource {

    public static final String KEY = "merchant";
    /** The body's optional {@code event}: absent means a paid order, so merchants integrated before refunds keep working. */
    private static final String PAID_EVENT = "paid";
    private static final String REFUND_EVENT = "refund";
    private static final String BATCH_FIELD = "orders";

    /** Most orders taken from one batch; the rest are left unprocessed and counted as ignored. */
    static final int MAX_BATCH = 300;

    /** Wire format of this source's body; deliberately not the internal {@link PaidOrder}. */
    record Payload(String event, String orderId, String identifier, BigDecimal amount, String currency, String refundId) {}

    private final MerchantIntegrationRepository integrationRepository;
    private final MerchantSecretCipher cipher;
    private final MerchantSignatureVerifier verifier;
    private final ObjectMapper objectMapper;

    public SignedMerchantSource(
        MerchantIntegrationRepository integrationRepository,
        MerchantSecretCipher cipher,
        MerchantSignatureVerifier verifier,
        ObjectMapper objectMapper
    ) {
        this.integrationRepository = integrationRepository;
        this.cipher = cipher;
        this.verifier = verifier;
        this.objectMapper = objectMapper;
    }

    @Override
    public String key() {
        return KEY;
    }

    @Override
    public Optional<ReceivedPayment> receive(RawWebhook raw) {
        String keyId = raw.headers().getFirst("X-BB-Key-Id");
        MerchantIntegration integration = keyId == null
            ? null
            : integrationRepository.findByKeyIdAndActiveTrueAndProvider(keyId.trim(), KEY).orElse(null);
        if (integration == null) {
            throw new WebhookRejectedException("Unknown or revoked key id " + keyId);
        }
        boolean authentic = verifier.verify(
            cipher.decrypt(integration.getCredentialsEncrypted()),
            raw.headers().getFirst("X-BB-Timestamp"),
            raw.headers().getFirst("X-BB-Signature"),
            raw.body()
        );
        if (!authentic) {
            throw new WebhookRejectedException("Bad signature or timestamp for integration " + integration.getId());
        }

        JsonNode root;
        try {
            root = objectMapper.readTree(raw.body());
        } catch (JacksonException e) {
            throw invalidBody(integration);
        }
        if (root != null && root.isObject() && root.has(BATCH_FIELD)) {
            return Optional.of(parseBatch(integration, root.get(BATCH_FIELD)));
        }
        try {
            return Optional.of(new ReceivedPayment(integration.getId(), integration.getRateLimitPerMinute(), false, List.of(parse(integration, objectMapper.treeToValue(root, Payload.class))), 0));
        } catch (JacksonException e) {
            throw invalidBody(integration);
        }
    }

    /** Takes the first {@link #MAX_BATCH} orders; one that can't be read is reported on its own and doesn't fail the others. */
    private ReceivedPayment parseBatch(MerchantIntegration integration, JsonNode orders) {
        if (!orders.isArray() || orders.isEmpty()) {
            throw new BadRequestException("Merchant batch from integration " + integration.getId() + " without orders.", "El lote no tiene compras.");
        }
        List<PaymentEvent> events = new ArrayList<>();
        for (int i = 0; i < Math.min(orders.size(), MAX_BATCH); i++) {
            JsonNode item = orders.get(i);
            try {
                events.add(parse(integration, objectMapper.treeToValue(item, Payload.class)));
            } catch (BadRequestException e) {
                events.add(new InvalidEvent(textOf(item, "orderId"), e.getPublicMessage()));
            } catch (JacksonException e) {
                events.add(new InvalidEvent(textOf(item, "orderId"), "La compra no es válida."));
            }
        }
        return new ReceivedPayment(integration.getId(), integration.getRateLimitPerMinute(), true, events, Math.max(0, orders.size() - MAX_BATCH));
    }

    private PaymentEvent parse(MerchantIntegration integration, Payload payload) {
        String event = payload.event() == null || payload.event().isBlank() ? PAID_EVENT : payload.event().trim().toLowerCase(Locale.ROOT);
        return switch (event) {
            case PAID_EVENT -> new PaidOrder(payload.orderId(), payload.identifier(), payload.amount(), payload.currency());
            case REFUND_EVENT -> new RefundedOrder(payload.orderId(), payload.refundId(), payload.amount(), payload.currency());
            default -> throw new BadRequestException("Unknown merchant webhook event '" + payload.event() + "' from integration " + integration.getId() + ".", "El tipo de evento no es válido.");
        };
    }

    private static BadRequestException invalidBody(MerchantIntegration integration) {
        return new BadRequestException("Unparseable merchant webhook body from integration " + integration.getId() + ".", "El cuerpo de la solicitud no es válido.");
    }

    private static String textOf(JsonNode item, String field) {
        JsonNode value = item == null ? null : item.get(field);
        return value != null && value.isString() ? value.asString() : null;
    }
}
