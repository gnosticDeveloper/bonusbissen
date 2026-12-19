package studio.gnosticdeveloper.bonusbissen.order;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import studio.gnosticdeveloper.bonusbissen.dto.response.OpenStatusResponse;
import studio.gnosticdeveloper.bonusbissen.entity.StaffRole;
import studio.gnosticdeveloper.bonusbissen.entity.Storefront;
import studio.gnosticdeveloper.bonusbissen.exception.BadRequestException;
import studio.gnosticdeveloper.bonusbissen.exception.ConflictException;
import studio.gnosticdeveloper.bonusbissen.exception.NotFoundException;
import studio.gnosticdeveloper.bonusbissen.exception.TooManyRequestsException;
import studio.gnosticdeveloper.bonusbissen.mercadopago.MercadoPagoConnectionService;
import studio.gnosticdeveloper.bonusbissen.mercadopago.MercadoPagoSellerClient;
import studio.gnosticdeveloper.bonusbissen.repository.StorefrontRepository;
import studio.gnosticdeveloper.bonusbissen.service.OpenStatusService;
import studio.gnosticdeveloper.bonusbissen.service.SubscriptionGuard;

/**
 * Creates digital menu orders and the Mercado Pago checkout that pays them, on the merchant's own
 * account. The database is never held open while Mercado Pago is called: the order is written
 * first, the preference is created outside any transaction, and a failure there deletes the
 * order again so nothing is left pending without a way to pay it.
 */
@Service
public class OrderService {

    private static final Logger log = LoggerFactory.getLogger(OrderService.class);
    /** What the staff list shows when no status is asked for: orders that were paid. Any status can be asked for explicitly. */
    private static final List<OrderStatus> DEFAULT_STAFF_LIST = List.of(OrderStatus.PENDING, OrderStatus.CONFIRMED, OrderStatus.REFUNDED);

    static final String CURRENCY = "ARS";
    private static final int MAX_IDEMPOTENCY_KEY_LENGTH = 80;

    private final CustomerOrderRepository orderRepository;
    private final StorefrontRepository storefrontRepository;
    private final OrderPricer pricer;
    private final OrderRateLimiter rateLimiter;
    private final SubscriptionGuard subscriptionGuard;
    private final OpenStatusService openStatusService;
    private final MercadoPagoConnectionService connectionService;
    private final MercadoPagoSellerClient sellerClient;
    private final TransactionTemplate transactions;
    private final Clock clock;
    private final String frontendUrl;
    private final long expirationMinutes;
    private final int maxPendingPerStorefront;
    private final int maxPendingPerUser;

    public OrderService(
        CustomerOrderRepository orderRepository,
        StorefrontRepository storefrontRepository,
        OrderPricer pricer,
        OrderRateLimiter rateLimiter,
        SubscriptionGuard subscriptionGuard,
        OpenStatusService openStatusService,
        MercadoPagoConnectionService connectionService,
        MercadoPagoSellerClient sellerClient,
        TransactionTemplate transactions,
        Clock clock,
        @Value("${app.mercadopago.orders.frontend-url}") String frontendUrl,
        @Value("${app.mercadopago.orders.expiration-minutes}") long expirationMinutes,
        @Value("${app.mercadopago.orders.max-pending-per-storefront}") int maxPendingPerStorefront,
        @Value("${app.mercadopago.orders.max-pending-per-user}") int maxPendingPerUser
    ) {
        this.orderRepository = orderRepository;
        this.storefrontRepository = storefrontRepository;
        this.pricer = pricer;
        this.rateLimiter = rateLimiter;
        this.subscriptionGuard = subscriptionGuard;
        this.openStatusService = openStatusService;
        this.connectionService = connectionService;
        this.sellerClient = sellerClient;
        this.transactions = transactions;
        this.clock = clock;
        this.frontendUrl = frontendUrl;
        this.expirationMinutes = expirationMinutes;
        this.maxPendingPerStorefront = maxPendingPerStorefront;
        this.maxPendingPerUser = maxPendingPerUser;
    }

    /**
     * @param userId         the signed-in customer, or null for a guest
     * @param idempotencyKey optional; each key may be used once per storefront, a repeat is a 409
     */
    public CheckoutResponse create(UUID storefrontId, OrderRequest request, UUID userId, String idempotencyKey) {
        validate(storefrontId, request, idempotencyKey);
        rateLimiter.check(storefrontId, userId);
        if (idempotencyKey != null) {
            if (orderRepository.findByStorefrontIdAndIdempotencyKey(storefrontId, idempotencyKey).isPresent()) {
                throw keyAlreadyUsed(storefrontId);
            }
        }

        Storefront storefront = storefrontRepository
            .findById(storefrontId)
            .filter(Storefront::isActive)
            .orElseThrow(() -> new NotFoundException("Storefront " + storefrontId + " not found or inactive", "No encontramos este local."));
        if (request.tableNumber() != null && storefront.isOnline()) {
            throw new BadRequestException("Table number sent to online storefront " + storefrontId, "Este local no tiene mesas.");
        }
        UUID organizationId = storefront.getOrganization().getId();
        subscriptionGuard.requireAvailableToCustomers(organizationId);
        if (openStatusService.statusOf(List.of(storefront)).get(storefrontId).state() == OpenStatusResponse.State.CLOSED) {
            throw new ConflictException("Storefront " + storefrontId + " is closed", "El local está cerrado en este momento.");
        }
        String accessToken = connectionService.accessTokenFor(organizationId);

        CustomerOrder order;
        try {
            order = transactions.execute(status -> insert(storefront, request, userId, idempotencyKey));
        } catch (DataIntegrityViolationException e) {
            // Two requests with the same key raced past the lookup above; the loser is refused like any reuse.
            if (idempotencyKey != null && orderRepository.findByStorefrontIdAndIdempotencyKey(storefrontId, idempotencyKey).isPresent()) {
                throw keyAlreadyUsed(storefrontId);
            }
            throw e;
        }

        try {
            Map<String, Object> created = sellerClient.createOrder(accessToken, order.getId().toString(), orderBody(order, storefront));
            String checkoutUrl = httpsUrl(created.get("checkout_url"));
            String mpOrderId = String.valueOf(created.get("id"));
            transactions.executeWithoutResult(status -> {
                CustomerOrder fresh = orderRepository.findById(order.getId()).orElseThrow();
                fresh.setMpOrderId(mpOrderId);
                fresh.setCheckoutUrl(checkoutUrl);
                fresh.setUpdatedAt(OffsetDateTime.now(clock));
                orderRepository.save(fresh);
            });
            log.info("Order {} created for storefront {} ({} {})", order.getId(), storefrontId, order.getTotal(), CURRENCY);
            return new CheckoutResponse(order.getId(), checkoutUrl);
        } catch (RuntimeException e) {
            log.error("Could not create the checkout for order {}; removing it", order.getId(), e);
            orderRepository.deleteById(order.getId());
            throw e;
        }
    }

    /** Status for whoever holds the order id (the id is random, so it is the capability). */
    @Transactional(readOnly = true)
    public OrderStatusResponse statusOf(UUID orderId) {
        CustomerOrder order = orderRepository
            .findById(orderId)
            .orElseThrow(() -> new NotFoundException("Order " + orderId + " not found", "No encontramos este pedido."));
        return new OrderStatusResponse(order.getId(), order.getStorefrontId(), order.getTableNumber(), order.getStatus(), order.getTotal());
    }

    /**
     * Orders for staff, newest first. Without a status filter the list shows paid orders (pending, confirmed, refunded). A cashier only sees
     * the storefront their session is signed into; an admin sees the whole organization, or one of
     * its storefronts when {@code requestedStorefrontId} is given.
     *
     * @param sessionStorefrontId the storefront of the staff session
     * @param status              optional filter, any status
     */
    @Transactional(readOnly = true)
    public Page<OrderResponse> listForStaff(
        UUID organizationId, StaffRole role, UUID sessionStorefrontId, UUID requestedStorefrontId, OrderStatus status, Pageable pageable
    ) {
        UUID storefrontId = scopeOf(role, sessionStorefrontId, requestedStorefrontId);
        List<OrderStatus> statuses = status == null ? DEFAULT_STAFF_LIST : List.of(status);
        Page<CustomerOrder> page = storefrontId == null
            ? orderRepository.findByOrganizationIdAndStatusIn(organizationId, statuses, pageable)
            : orderRepository.findByOrganizationIdAndStorefrontIdAndStatusIn(organizationId, storefrontId, statuses, pageable);
        return page.map(OrderResponse::of);
    }

    /** One order, whatever its status; anything out of the caller's scope is a 404. */
    @Transactional(readOnly = true)
    public OrderResponse findForStaff(UUID orderId, UUID organizationId, StaffRole role, UUID sessionStorefrontId) {
        UUID storefrontId = scopeOf(role, sessionStorefrontId, null);
        return orderRepository
            .findById(orderId)
            .filter(o -> o.getOrganizationId().equals(organizationId))
            .filter(o -> storefrontId == null || o.getStorefrontId().equals(storefrontId))
            .map(OrderResponse::of)
            .orElseThrow(() -> new NotFoundException("Order " + orderId + " not found for staff", "No encontramos este pedido."));
    }

    /** The storefront a staff query is limited to, or null for the whole organization (admins only). */
    private static UUID scopeOf(StaffRole role, UUID sessionStorefrontId, UUID requestedStorefrontId) {
        if (role == StaffRole.ADMIN) {
            return requestedStorefrontId;
        }
        if (sessionStorefrontId == null || (requestedStorefrontId != null && !requestedStorefrontId.equals(sessionStorefrontId))) {
            throw new AccessDeniedException("Staff may only see orders of their own storefront");
        }
        return sessionStorefrontId;
    }

    private CustomerOrder insert(Storefront storefront, OrderRequest request, UUID userId, String idempotencyKey) {
        if (orderRepository.countByStorefrontIdAndStatus(storefront.getId(), OrderStatus.PENDING_PAYMENT) >= maxPendingPerStorefront) {
            throw new TooManyRequestsException(
                "Storefront " + storefront.getId() + " has too many unpaid orders",
                "Este local tiene demasiados pedidos sin pagar. Probá de nuevo en unos minutos.",
                60
            );
        }
        if (userId != null && orderRepository.countByUserIdAndStatus(userId, OrderStatus.PENDING_PAYMENT) >= maxPendingPerUser) {
            throw new TooManyRequestsException(
                "User " + userId + " has too many unpaid orders",
                "Tenés varios pedidos sin pagar. Pagalos o esperá a que venzan antes de hacer otro.",
                60
            );
        }
        OrderPricer.Priced priced = pricer.price(storefront.getId(), request.lines());
        OffsetDateTime now = OffsetDateTime.now(clock);
        CustomerOrder order = new CustomerOrder();
        order.setId(UUID.randomUUID());
        order.setStorefrontId(storefront.getId());
        order.setOrganizationId(storefront.getOrganization().getId());
        order.setUserId(userId);
        order.setTableNumber(request.tableNumber());
        order.setStatus(OrderStatus.PENDING_PAYMENT);
        order.setTotal(priced.total());
        order.setCurrency(CURRENCY);
        order.setIdempotencyKey(idempotencyKey);
        order.setCreatedAt(now);
        order.setUpdatedAt(now);
        order.setExpiresAt(now.plusMinutes(expirationMinutes));
        priced.lines().forEach(order::addLine);
        return orderRepository.saveAndFlush(order);
    }

    /** The Orders API body: amounts are strings with two decimals, and unknown properties are rejected by MP. */
    private Map<String, Object> orderBody(CustomerOrder order, Storefront storefront) {
        List<Map<String, Object>> items = new ArrayList<>();
        for (OrderLine line : order.getLines()) {
            String title = line.getName();
            if (!line.getOptions().isEmpty()) {
                title += " (" + line.getOptions().stream().map(OrderLineOption::getName).collect(Collectors.joining(", ")) + ")";
            }
            BigDecimal unit = line.getLineTotal().divide(BigDecimal.valueOf(line.getQuantity()));
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("title", title.length() > 250 ? title.substring(0, 250) : title);
            item.put("quantity", line.getQuantity());
            item.put("unit_price", amount(unit));
            items.add(item);
        }
        String back = frontendUrl + "/s/" + storefront.getId() + "/menu?order=" + order.getId();
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("type", "online");
        body.put("processing_mode", "manual");
        body.put("capture_mode", "automatic");
        body.put("total_amount", amount(order.getTotal()));
        body.put("external_reference", order.getId().toString());
        body.put("expiration_time", Duration.ofMinutes(expirationMinutes).toString());
        body.put("items", items);
        body.put("config", Map.of("online", Map.of("success_url", back, "pending_url", back, "failure_url", back, "auto_return", "approved")));
        return body;
    }

    private static String amount(BigDecimal value) {
        return value.setScale(2, RoundingMode.UNNECESSARY).toPlainString();
    }

    /** A key is good for one order only: reusing it never returns the earlier checkout, whoever asks. */
    private static ConflictException keyAlreadyUsed(UUID storefrontId) {
        return new ConflictException(
            "Idempotency key already used at storefront " + storefrontId,
            "Esa solicitud ya se usó. Armá el pedido de nuevo."
        );
    }

    private static void validate(UUID storefrontId, OrderRequest request, String idempotencyKey) {
        if (request.storefrontId() != null && !request.storefrontId().equals(storefrontId)) {
            throw new BadRequestException("Body storefrontId does not match the URL", "El pedido no corresponde a este local.");
        }
        int options = request.lines().stream().mapToInt(l -> l.optionIds() == null ? 0 : l.optionIds().size()).sum();
        if (options > OrderRequest.MAX_OPTIONS) {
            throw new BadRequestException("Order has " + options + " options", "El pedido tiene demasiadas opciones.");
        }
        if (idempotencyKey != null && (idempotencyKey.isBlank() || idempotencyKey.length() > MAX_IDEMPOTENCY_KEY_LENGTH)) {
            throw new BadRequestException("Invalid Idempotency-Key", "La clave de solicitud no es válida.");
        }
    }

    private static String httpsUrl(Object url) {
        if (url instanceof String s && s.startsWith("https://")) {
            return s;
        }
        throw new IllegalStateException("Mercado Pago returned no https checkout url");
    }
}
