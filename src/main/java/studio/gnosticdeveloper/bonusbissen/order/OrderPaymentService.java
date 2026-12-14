package studio.gnosticdeveloper.bonusbissen.order;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import studio.gnosticdeveloper.bonusbissen.mercadopago.MercadoPagoConnection;
import studio.gnosticdeveloper.bonusbissen.mercadopago.MercadoPagoConnectionRepository;
import studio.gnosticdeveloper.bonusbissen.mercadopago.MercadoPagoConnectionService;
import studio.gnosticdeveloper.bonusbissen.mercadopago.MercadoPagoSellerClient;

/**
 * Applies Mercado Pago notifications to orders. A notification is only a pointer: the order or
 * payment itself is fetched from MP with the merchant's token and must match one of that merchant's
 * orders, its currency and its amount before anything changes. Everything is idempotent, since
 * MP retries and may deliver out of order.
 */
@Service
public class OrderPaymentService {

    private static final Logger log = LoggerFactory.getLogger(OrderPaymentService.class);

    private final CustomerOrderRepository orderRepository;
    private final MercadoPagoConnectionRepository connectionRepository;
    private final MercadoPagoConnectionService connectionService;
    private final MercadoPagoSellerClient sellerClient;
    private final TransactionTemplate transactions;
    private final Clock clock;

    public OrderPaymentService(
        CustomerOrderRepository orderRepository,
        MercadoPagoConnectionRepository connectionRepository,
        MercadoPagoConnectionService connectionService,
        MercadoPagoSellerClient sellerClient,
        TransactionTemplate transactions,
        Clock clock
    ) {
        this.orderRepository = orderRepository;
        this.connectionRepository = connectionRepository;
        this.connectionService = connectionService;
        this.sellerClient = sellerClient;
        this.transactions = transactions;
        this.clock = clock;
    }

    private enum Outcome { PAID, REFUNDED, OTHER }

    /** What a Mercado Pago resource says about one of our orders. */
    private record Reading(UUID orderId, Outcome outcome, String amount, String currency) {}

    /**
     * Handles a notification. It only says which Mercado Pago account it is for and which resource
     * changed; the resource is fetched with that merchant's token and trusted only if it names one of
     * that merchant's own orders and matches its amount and currency.
     *
     * @param type          the notification topic: {@code order} (Orders API) or the legacy {@code payment}
     * @param resourceId    the id of the order or payment
     * @param sellerUserId  the Mercado Pago user id of the merchant the notification is for
     */
    public void handleNotification(String type, String resourceId, String sellerUserId) {
        if (sellerUserId == null || resourceId == null) {
            log.warn("Notification without a seller or resource id ignored (type={}, resource={}, seller={})", type, resourceId, sellerUserId);
            return;
        }
        Optional<MercadoPagoConnection> connection = connectionRepository.findFirstByMpUserId(sellerUserId);
        if (connection.isEmpty()) {
            log.warn("Notification for unknown Mercado Pago account {} ignored", sellerUserId);
            return;
        }
        String accessToken = connectionService.accessTokenFor(connection.get().getOrganizationId());
        Reading reading;
        if ("payment".equals(type)) {
            reading = readPayment(sellerClient.getPayment(accessToken, resourceId));
        } else if (type != null && type.startsWith("order")) {
            reading = readOrder(sellerClient.getOrder(accessToken, resourceId));
        } else {
            return;
        }
        if (reading == null) {
            log.error("Resource {} does not reference an order of ours; ignoring", resourceId);
            return;
        }

        CustomerOrder order = orderRepository.findById(reading.orderId()).orElse(null);
        if (order == null || !isOwnedBy(order, sellerUserId)) {
            log.error("Resource {} references order {}, which is not an order of account {}; ignoring", resourceId, reading.orderId(), sellerUserId);
            return;
        }
        if (reading.outcome() == Outcome.PAID) {
            if (!matches(order, reading)) {
                log.error("Resource {} for order {} has amount {} {}, expected {} {}; ignoring", resourceId, order.getId(),
                    reading.amount(), reading.currency(), order.getTotal(), order.getCurrency());
                return;
            }
            markPaid(order.getId(), resourceId);
        } else if (reading.outcome() == Outcome.REFUNDED) {
            markRefunded(order.getId(), resourceId);
        }
    }

    private boolean isOwnedBy(CustomerOrder order, String sellerUserId) {
        return connectionRepository.findById(order.getOrganizationId()).map(c -> sellerUserId.equals(c.getMpUserId())).orElse(false);
    }

    private static Reading readOrder(Map<String, Object> mpOrder) {
        UUID reference = parseId(mpOrder.get("external_reference"));
        if (reference == null) {
            return null;
        }
        String status = String.valueOf(mpOrder.get("status"));
        Outcome outcome = "processed".equals(status) ? Outcome.PAID : "refunded".equals(status) ? Outcome.REFUNDED : Outcome.OTHER;
        return new Reading(reference, outcome, text(mpOrder.get("total_amount")), text(mpOrder.get("currency")));
    }

    private static Reading readPayment(Map<String, Object> payment) {
        UUID reference = parseId(payment.get("external_reference"));
        if (reference == null) {
            return null;
        }
        String status = String.valueOf(payment.get("status"));
        Outcome outcome = "approved".equals(status) ? Outcome.PAID
            : "refunded".equals(status) || "charged_back".equals(status) ? Outcome.REFUNDED : Outcome.OTHER;
        return new Reading(reference, outcome, text(payment.get("transaction_amount")), text(payment.get("currency_id")));
    }

    private static UUID parseId(Object value) {
        try {
            return value == null ? null : UUID.fromString(value.toString());
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    private static String text(Object value) {
        return value == null ? null : value.toString();
    }

    private void markPaid(UUID orderId, String paymentId) {
        transactions.executeWithoutResult(tx -> {
            CustomerOrder order = orderRepository.findByIdForUpdate(orderId).orElseThrow();
            if (order.getStatus() == OrderStatus.PAID || order.getStatus() == OrderStatus.REFUNDED) {
                if (!paymentId.equals(order.getMpPaymentId())) {
                    log.warn("Order {} was already paid with payment {}; payment {} may need a manual refund", orderId, order.getMpPaymentId(), paymentId);
                }
                return;
            }
            // PENDING_PAYMENT, or EXPIRED when the money arrived after the window: it was paid, so it is.
            OffsetDateTime now = OffsetDateTime.now(clock);
            order.setStatus(OrderStatus.PAID);
            order.setMpPaymentId(paymentId);
            order.setPaidAt(now);
            order.setUpdatedAt(now);
            orderRepository.save(order);
            log.info("Order {} paid (payment {})", orderId, paymentId);
        });
    }

    private void markRefunded(UUID orderId, String paymentId) {
        transactions.executeWithoutResult(tx -> {
            CustomerOrder order = orderRepository.findByIdForUpdate(orderId).orElseThrow();
            if (order.getStatus() != OrderStatus.PAID || !paymentId.equals(order.getMpPaymentId())) {
                return;
            }
            order.setStatus(OrderStatus.REFUNDED);
            order.setUpdatedAt(OffsetDateTime.now(clock));
            orderRepository.save(order);
            log.info("Order {} refunded (payment {})", orderId, paymentId);
        });
    }

    private static boolean matches(CustomerOrder order, Reading reading) {
        if (!order.getCurrency().equals(reading.currency()) || reading.amount() == null) {
            return false;
        }
        try {
            return order.getTotal().compareTo(new BigDecimal(reading.amount())) == 0;
        } catch (NumberFormatException e) {
            return false;
        }
    }

    /** Unpaid orders past their window become EXPIRED. */
    @Scheduled(cron = "${app.mercadopago.orders.expire-cron}")
    public void expireUnpaidOrders() {
        // A @Scheduled method that throws gets deregistered, so nothing escapes this wrapper.
        try {
            Integer expired = transactions.execute(tx -> orderRepository.expire(OrderStatus.PENDING_PAYMENT, OrderStatus.EXPIRED, OffsetDateTime.now(clock)));
            if (expired != null && expired > 0) {
                log.info("Expired {} unpaid orders", expired);
            }
        } catch (RuntimeException e) {
            log.error("Expiring unpaid orders failed", e);
        }
    }
}
