package studio.gnosticdeveloper.bonusbissen.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.io.IOException;
import java.math.BigDecimal;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicInteger;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.web.util.UriComponentsBuilder;
import studio.gnosticdeveloper.bonusbissen.dto.request.MenuCategoryRequest;
import studio.gnosticdeveloper.bonusbissen.dto.request.MenuItemRequest;
import studio.gnosticdeveloper.bonusbissen.dto.request.MenuOptionGroupRequest;
import studio.gnosticdeveloper.bonusbissen.dto.request.MenuOptionRequest;
import studio.gnosticdeveloper.bonusbissen.dto.request.MenuSectionRequest;
import studio.gnosticdeveloper.bonusbissen.dto.response.MenuResponse;
import studio.gnosticdeveloper.bonusbissen.entity.OpeningPeriod;
import studio.gnosticdeveloper.bonusbissen.entity.Organization;
import studio.gnosticdeveloper.bonusbissen.entity.StaffRole;
import studio.gnosticdeveloper.bonusbissen.entity.Storefront;
import studio.gnosticdeveloper.bonusbissen.entity.User;
import studio.gnosticdeveloper.bonusbissen.mercadopago.MercadoPagoApiException;
import studio.gnosticdeveloper.bonusbissen.mercadopago.MercadoPagoConnectionRepository;
import studio.gnosticdeveloper.bonusbissen.mercadopago.MercadoPagoOAuthClient;
import studio.gnosticdeveloper.bonusbissen.mercadopago.MercadoPagoSellerClient;
import studio.gnosticdeveloper.bonusbissen.mercadopago.OAuthTokens;
import studio.gnosticdeveloper.bonusbissen.order.CheckoutResponse;
import studio.gnosticdeveloper.bonusbissen.order.CustomerOrder;
import studio.gnosticdeveloper.bonusbissen.order.CustomerOrderRepository;
import studio.gnosticdeveloper.bonusbissen.order.OrderPaymentService;
import studio.gnosticdeveloper.bonusbissen.order.OrderStatus;
import studio.gnosticdeveloper.bonusbissen.repository.MenuItemRepository;

/** Digital menu orders paid through the merchant's own Mercado Pago account (OAuth connection, checkout, webhook). */
@TestPropertySource(properties = {
    "app.merchant.encryption-key=MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=",
    "app.mercadopago.oauth.client-id=test-client",
    "app.mercadopago.oauth.client-secret=test-secret",
    "app.mercadopago.oauth.dashboard-url=http://dashboard.test/settings",
    "app.mercadopago.orders.webhook-secret=orders-secret",
    "app.mercadopago.orders.rate-limit-per-minute=50",
    "app.mercadopago.orders.user-rate-limit-per-minute=1000",
    "app.mercadopago.orders.max-pending-per-user=3"
})
class OrderIntegrationTest extends AbstractIntegrationTest {

    private static final String ORDERS_SECRET = "orders-secret";
    private static final String PW = TEST_USER_PASSWORD;

    @MockitoBean
    private MercadoPagoOAuthClient oauthClient;

    @MockitoBean
    private MercadoPagoSellerClient sellerClient;

    @Autowired
    private CustomerOrderRepository orderRepository;

    @Autowired
    private MercadoPagoConnectionRepository connectionRepository;

    @Autowired
    private MenuItemRepository menuItemRepository;

    @Autowired
    private OrderPaymentService paymentService;

    /** A business with a menu: a pizza (size 1/1, extras 0/2), a soda, and an admin. Not yet connected to MP. */
    private record Shop(Organization org, Storefront storefront, String admin, MenuResponse.Item pizza, MenuResponse.Item soda) {
        UUID size(int i) {
            return pizza.optionGroups().get(0).options().get(i).id();
        }

        UUID extra(int i) {
            return pizza.optionGroups().get(1).options().get(i).id();
        }
    }

    private static final AtomicInteger MP_ACCOUNTS = new AtomicInteger(424_000);

    @BeforeEach
    void stubMercadoPago() {
        // every connection gets its own Mercado Pago account, as real merchants do
        when(oauthClient.exchangeCode(anyString())).thenAnswer(call ->
            new OAuthTokens("APP_USR-access-secret", "TG-refresh-secret", 15_552_000L, String.valueOf(MP_ACCOUNTS.incrementAndGet())));
        when(sellerClient.createOrder(anyString(), anyString(), anyMap())).thenReturn(Map.of("id", "ORD-1", "checkout_url", "https://mp.test/checkout"));
    }

    // ---- fixtures ----

    private Organization newOrganization(String name) {
        Organization organization = new Organization();
        organization.setName(name);
        return organizationRepository.save(organization);
    }

    private Storefront newStorefront(Organization org, String name) {
        Storefront storefront = new Storefront();
        storefront.setOrganization(org);
        storefront.setName(name);
        storefront.setAddress("1 Order St");
        return storefrontRepository.save(storefront);
    }

    private <T> ResponseEntity<T> admin(String token, HttpMethod method, String path, Object body, Class<T> type) {
        return restTemplate.exchange(baseUrl() + path, method, body == null ? authed(token) : authed(token, body), type);
    }

    private Shop shop(String tag) {
        Organization org = newOrganization("Org " + tag);
        Storefront storefront = newStorefront(org, "Shop " + tag);
        createEmployee("ord-admin-" + tag, PW, StaffRole.ADMIN, org, storefront);
        String token = loginEmployee("ord-admin-" + tag, PW, org.getId());

        MenuResponse.Section section = admin(token, HttpMethod.POST, "/storefronts/" + storefront.getId() + "/menu/sections", new MenuSectionRequest("Comidas", null), MenuResponse.Section.class).getBody();
        MenuResponse.Category category = admin(token, HttpMethod.POST, "/menu/sections/" + section.id() + "/categories", new MenuCategoryRequest("Todo", null), MenuResponse.Category.class).getBody();
        MenuResponse.Item pizza = admin(token, HttpMethod.POST, "/menu/categories/" + category.id() + "/items", new MenuItemRequest("Pizza", null, new BigDecimal("8000.00"), null, null, List.of(
            new MenuOptionGroupRequest("Tamaño", 1, 1, List.of(new MenuOptionRequest("Chica", BigDecimal.ZERO, null), new MenuOptionRequest("Grande", new BigDecimal("500.00"), null))),
            new MenuOptionGroupRequest("Extras", 0, 2, List.of(new MenuOptionRequest("Queso", new BigDecimal("200.00"), null), new MenuOptionRequest("Huevo", new BigDecimal("150.00"), null), new MenuOptionRequest("Panceta", new BigDecimal("300.00"), null))))), MenuResponse.Item.class).getBody();
        MenuResponse.Item soda = admin(token, HttpMethod.POST, "/menu/categories/" + category.id() + "/items", new MenuItemRequest("Gaseosa", null, new BigDecimal("300.00"), null, null, null), MenuResponse.Item.class).getBody();
        return new Shop(org, storefront, token, pizza, soda);
    }

    /** Connects the shop's organization through the real OAuth round-trip (Mercado Pago itself is mocked). */
    private Shop connectedShop(String tag) {
        Shop shop = shop(tag);
        connect(shop);
        return shop;
    }

    private String authorizeState(String adminToken) {
        ResponseEntity<Map> response = admin(adminToken, HttpMethod.POST, "/mercadopago/connection/authorize-url", null, Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        return UriComponentsBuilder.fromUriString((String) response.getBody().get("url")).build().getQueryParams().getFirst("state");
    }

    private HttpResponse<Void> callback(String code, String state) {
        try {
            String query = (code == null ? "" : "code=" + code + "&") + (state == null ? "" : "state=" + state);
            return HttpClient.newHttpClient().send(
                HttpRequest.newBuilder(URI.create(baseUrl() + "/mercadopago/oauth/callback?" + query)).GET().build(),
                HttpResponse.BodyHandlers.discarding()
            );
        } catch (IOException | InterruptedException e) {
            throw new IllegalStateException(e);
        }
    }

    private void connect(Shop shop) {
        HttpResponse<Void> response = callback("the-code", authorizeState(shop.admin()));
        assertThat(response.headers().firstValue("Location")).hasValueSatisfying(l -> assertThat(l).endsWith("mercadopago=connected"));
    }

    private static Map<String, Object> line(UUID itemId, List<UUID> optionIds, int quantity) {
        Map<String, Object> line = new HashMap<>();
        line.put("itemId", itemId);
        line.put("optionIds", optionIds);
        line.put("quantity", quantity);
        return line;
    }

    @SafeVarargs
    private static Map<String, Object> body(Map<String, Object>... lines) {
        return Map.of("lines", List.of(lines));
    }

    private ResponseEntity<String> place(Storefront storefront, Object body, String bearer, String idempotencyKey) {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        if (bearer != null) {
            headers.setBearerAuth(bearer);
        }
        if (idempotencyKey != null) {
            headers.set("Idempotency-Key", idempotencyKey);
        }
        return restTemplate.exchange(baseUrl() + "/discover/" + storefront.getId() + "/orders", HttpMethod.POST, new HttpEntity<>(body, headers), String.class);
    }

    private ResponseEntity<String> place(Storefront storefront, Object body) {
        return place(storefront, body, null, null);
    }

    private CheckoutResponse placeOk(Shop shop, Object body) {
        ResponseEntity<CheckoutResponse> response = restTemplate.exchange(
            baseUrl() + "/discover/" + shop.storefront().getId() + "/orders", HttpMethod.POST,
            new HttpEntity<>(body, jsonHeaders()), CheckoutResponse.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return response.getBody();
    }

    private static HttpHeaders jsonHeaders() {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        return headers;
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> pizzaOrder(Shop shop) {
        return body(line(shop.pizza().id(), List.of(shop.size(1), shop.extra(0)), 2), line(shop.soda().id(), List.of(), 1));
    }

    private int ordersOf(Storefront storefront) {
        return (int) orderRepository.findAll().stream().filter(o -> o.getStorefrontId().equals(storefront.getId())).count();
    }

    // ---- OAuth connection ----

    @Test
    void adminConnectsThroughOAuthAndTokensAreStoredEncrypted() {
        Shop shop = shop("conn");
        assertThat(admin(shop.admin(), HttpMethod.GET, "/mercadopago/connection", null, Map.class).getBody()).containsEntry("connected", false);

        ResponseEntity<Map> authorize = admin(shop.admin(), HttpMethod.POST, "/mercadopago/connection/authorize-url", null, Map.class);
        String url = (String) authorize.getBody().get("url");
        assertThat(url).contains("client_id=test-client", "response_type=code", "state=");

        String state = UriComponentsBuilder.fromUriString(url).build().getQueryParams().getFirst("state");
        HttpResponse<Void> response = callback("the-code", state);
        assertThat(response.statusCode()).isEqualTo(302);
        assertThat(response.headers().firstValue("Location")).hasValue("http://dashboard.test/settings?mercadopago=connected");

        assertThat(admin(shop.admin(), HttpMethod.GET, "/mercadopago/connection", null, Map.class).getBody())
            .containsEntry("connected", true).containsEntry("needsReconnect", false);
        var stored = connectionRepository.findById(shop.org().getId()).orElseThrow();
        assertThat(stored.getMpUserId()).startsWith("424");
        assertThat(stored.getAccessToken()).doesNotContain("APP_USR-access-secret");
        assertThat(stored.getRefreshToken()).doesNotContain("TG-refresh-secret");
    }

    @Test
    void theOAuthStateIsSingleUseAndForgedOrMissingStatesAreRejected() {
        Shop shop = shop("state");
        String state = authorizeState(shop.admin());

        assertThat(callback("c", state).headers().firstValue("Location")).hasValue("http://dashboard.test/settings?mercadopago=connected");
        assertThat(callback("c", state).headers().firstValue("Location")).hasValue("http://dashboard.test/settings?mercadopago=error");
        assertThat(callback("c", "forged-state").headers().firstValue("Location")).hasValue("http://dashboard.test/settings?mercadopago=error");
        assertThat(callback("c", null).headers().firstValue("Location")).hasValue("http://dashboard.test/settings?mercadopago=error");
        assertThat(callback(null, authorizeState(shop.admin())).headers().firstValue("Location")).hasValue("http://dashboard.test/settings?mercadopago=error");
    }

    @Test
    void aFailedTokenExchangeLeavesTheOrganizationDisconnected() {
        Shop shop = shop("exfail");
        when(oauthClient.exchangeCode(anyString())).thenThrow(new MercadoPagoApiException("boom", 400));

        assertThat(callback("c", authorizeState(shop.admin())).headers().firstValue("Location")).hasValue("http://dashboard.test/settings?mercadopago=error");
        assertThat(connectionRepository.findById(shop.org().getId())).isEmpty();
    }

    @Test
    void onlyAnAdminCanManageTheConnectionAndOnlyOwnOrg() {
        Shop shop = connectedShop("connauth");
        Shop other = connectedShop("connauth-other");
        createEmployee("ord-cashier-connauth", PW, StaffRole.CASHIER, shop.org(), shop.storefront());
        String cashier = loginEmployee("ord-cashier-connauth", PW, shop.org().getId());

        assertThat(admin(cashier, HttpMethod.POST, "/mercadopago/connection/authorize-url", null, String.class).getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(admin(cashier, HttpMethod.DELETE, "/mercadopago/connection", null, String.class).getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(restTemplate.getForEntity(baseUrl() + "/mercadopago/connection", String.class).getStatusCode().is4xxClientError()).isTrue();

        assertThat(admin(shop.admin(), HttpMethod.DELETE, "/mercadopago/connection", null, Void.class).getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
        assertThat(connectionRepository.findById(shop.org().getId())).isEmpty();
        assertThat(connectionRepository.findById(other.org().getId())).isPresent();
    }

    // ---- placing an order ----

    @Test
    void pricesComeFromTheMenuNotTheClientAndTheCheckoutIsBuiltOnTheMerchantAccount() {
        Shop shop = connectedShop("happy");
        Map<String, Object> request = new HashMap<>(pizzaOrder(shop));
        request.put("total", 1);
        request.put("storefrontId", shop.storefront().getId());

        ResponseEntity<String> raw = place(shop.storefront(), request);
        assertThat(raw.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        CheckoutResponse checkout = placeOk(shop, pizzaOrder(shop));
        assertThat(checkout.checkoutUrl()).isEqualTo("https://mp.test/checkout");

        CustomerOrder order = orderRepository.findById(checkout.orderId()).orElseThrow();
        // (8000 + 500 + 200) * 2 + 300
        assertThat(order.getTotal()).isEqualByComparingTo("17700.00");
        assertThat(order.getStatus()).isEqualTo(OrderStatus.PENDING_PAYMENT);
        assertThat(order.getUserId()).isNull();
        assertThat(order.getOrganizationId()).isEqualTo(shop.org().getId());

        ArgumentCaptor<String> token = ArgumentCaptor.forClass(String.class);
        ArgumentCaptor<String> idempotency = ArgumentCaptor.forClass(String.class);
        @SuppressWarnings("unchecked")
        ArgumentCaptor<Map<String, Object>> sentOrder = ArgumentCaptor.forClass(Map.class);
        verify(sellerClient, times(2)).createOrder(token.capture(), idempotency.capture(), sentOrder.capture());
        assertThat(token.getValue()).isEqualTo("APP_USR-access-secret");
        assertThat(idempotency.getValue()).isEqualTo(checkout.orderId().toString());
        Map<String, Object> sent = sentOrder.getValue();
        assertThat(sent).containsEntry("type", "online").containsEntry("processing_mode", "manual")
            .containsEntry("external_reference", checkout.orderId().toString()).containsEntry("total_amount", "17700.00")
            .containsEntry("expiration_time", "PT1H").doesNotContainKey("notification_url");
        @SuppressWarnings("unchecked")
        Map<String, Object> online = (Map<String, Object>) ((Map<String, Object>) sent.get("config")).get("online");
        assertThat((String) online.get("success_url")).isEqualTo("https://bonusbissen.store/s/" + shop.storefront().getId() + "/menu?order=" + checkout.orderId());
        assertThat(online).containsEntry("auto_return", "approved");
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> items = (List<Map<String, Object>>) sent.get("items");
        BigDecimal sum = items.stream().map(i -> new BigDecimal((String) i.get("unit_price")).multiply(BigDecimal.valueOf((Integer) i.get("quantity")))).reduce(BigDecimal.ZERO, BigDecimal::add);
        assertThat(sum).isEqualByComparingTo("17700.00");
        assertThat(items).allSatisfy(i -> assertThat(i.keySet()).containsOnly("title", "quantity", "unit_price"));
        assertThat((String) items.get(0).get("title")).contains("Pizza", "Grande", "Queso");
    }

    @Test
    void aSignedInCustomerIsRecordedOnTheOrderAndAGuestNeedsNoAccount() {
        Shop shop = connectedShop("who");
        User user = createUser("order-customer");
        String token = loginUser("order-customer");

        CheckoutResponse mine = restTemplate.exchange(baseUrl() + "/discover/" + shop.storefront().getId() + "/orders", HttpMethod.POST,
            authed(token, pizzaOrder(shop)), CheckoutResponse.class).getBody();
        CheckoutResponse guest = placeOk(shop, pizzaOrder(shop));

        assertThat(orderRepository.findById(mine.orderId()).orElseThrow().getUserId()).isEqualTo(user.getId());
        assertThat(orderRepository.findById(guest.orderId()).orElseThrow().getUserId()).isNull();
    }

    @Test
    void badSelectionsAreRejectedAndNothingIsCreated() {
        Shop shop = connectedShop("bad");
        Shop foreign = shop("bad-foreign");
        UUID chica = shop.size(0);

        // a required group left empty, and too many of a 1/1 group
        assertThat(place(shop.storefront(), body(line(shop.pizza().id(), List.of(), 1))).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(place(shop.storefront(), body(line(shop.pizza().id(), List.of(chica, shop.size(1)), 1))).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        // an optional group above its max
        assertThat(place(shop.storefront(), body(line(shop.pizza().id(), List.of(chica, shop.extra(0), shop.extra(1), shop.extra(2)), 1))).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        // the same option twice, and an option that does not exist
        assertThat(place(shop.storefront(), body(line(shop.pizza().id(), List.of(chica, shop.extra(0), shop.extra(0)), 1))).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(place(shop.storefront(), body(line(shop.pizza().id(), List.of(chica, UUID.randomUUID()), 1))).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        // an option of another business's dish, and another business's dish
        assertThat(place(shop.storefront(), body(line(shop.pizza().id(), List.of(foreign.size(0)), 1))).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(place(shop.storefront(), body(line(foreign.soda().id(), List.of(), 1))).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(place(shop.storefront(), body(line(UUID.randomUUID(), List.of(), 1))).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);

        assertThat(ordersOf(shop.storefront())).isZero();
        verify(sellerClient, never()).createOrder(anyString(), anyString(), anyMap());
    }

    @Test
    void soldOutDishesAndOptionsCannotBeOrdered() {
        Shop shop = connectedShop("soldout");
        var soda = menuItemRepository.findById(shop.soda().id()).orElseThrow();
        soda.setAvailable(false);
        menuItemRepository.save(soda);

        assertThat(place(shop.storefront(), body(line(shop.soda().id(), List.of(), 1))).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);

        admin(shop.admin(), HttpMethod.PATCH, "/menu/options/" + shop.size(1) + "/availability", Map.of("available", false), String.class);
        assertThat(place(shop.storefront(), body(line(shop.pizza().id(), List.of(shop.size(1)), 1))).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    void malformedRequestsAre400NeverA500() {
        Shop shop = connectedShop("malformed");
        UUID soda = shop.soda().id();

        assertThat(place(shop.storefront(), Map.of("lines", List.of())).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(place(shop.storefront(), Map.of()).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(place(shop.storefront(), Map.of("lines", Collections.singletonList(null))).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(place(shop.storefront(), body(line(soda, List.of(), 0))).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(place(shop.storefront(), body(line(soda, List.of(), 100))).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(place(shop.storefront(), body(line(soda, Collections.singletonList(null), 1))).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        Map<String, Object> longNote = line(soda, List.of(), 1);
        longNote.put("note", "x".repeat(201));
        assertThat(place(shop.storefront(), body(longNote)).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(place(shop.storefront(), Map.of("storefrontId", UUID.randomUUID(), "lines", List.of(line(soda, List.of(), 1)))).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);

        List<Map<String, Object>> tooMany = new ArrayList<>();
        for (int i = 0; i < 51; i++) {
            tooMany.add(line(soda, List.of(), 1));
        }
        assertThat(place(shop.storefront(), Map.of("lines", tooMany)).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(ordersOf(shop.storefront())).isZero();
    }

    @Test
    void aFreeOrderIsRejected() {
        Shop shop = connectedShop("free");
        var soda = menuItemRepository.findById(shop.soda().id()).orElseThrow();
        soda.setPrice(BigDecimal.ZERO);
        menuItemRepository.save(soda);

        assertThat(place(shop.storefront(), body(line(shop.soda().id(), List.of(), 1))).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    void aTotalBeyondTheColumnIs400NotA500() {
        Shop shop = connectedShop("huge");
        var soda = menuItemRepository.findById(shop.soda().id()).orElseThrow();
        soda.setPrice(new BigDecimal("9999999999.99"));
        menuItemRepository.save(soda);

        assertThat(place(shop.storefront(), body(line(shop.soda().id(), List.of(), 99))).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    void anUnconnectedBusinessCannotTakeOrders() {
        Shop shop = shop("unconnected");

        assertThat(place(shop.storefront(), pizzaOrder(shop)).getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(ordersOf(shop.storefront())).isZero();
    }

    @Test
    void aBusinessThatMustReconnectCannotTakeOrders() {
        Shop shop = connectedShop("reconnect");
        var connection = connectionRepository.findById(shop.org().getId()).orElseThrow();
        connection.setNeedsReconnect(true);
        connectionRepository.save(connection);

        assertThat(place(shop.storefront(), pizzaOrder(shop)).getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
    }

    @Test
    void aLapsedBusinessAnswers402() {
        Shop shop = connectedShop("lapsed");
        shop.org().setSubscriptionEndsAt(OffsetDateTime.now().minusDays(1));
        organizationRepository.save(shop.org());

        assertThat(place(shop.storefront(), pizzaOrder(shop)).getStatusCode()).isEqualTo(HttpStatus.PAYMENT_REQUIRED);
    }

    @Test
    void aClosedStorefrontCannotTakeOrdersAndAnInactiveOrUnknownOneIs404() {
        Shop shop = connectedShop("closed");
        int tomorrow = LocalDate.now(ZoneId.of("America/Argentina/Buenos_Aires")).plusDays(1).getDayOfWeek().getValue();
        Storefront storefront = storefrontRepository.findById(shop.storefront().getId()).orElseThrow();
        storefront.getHours().add(new OpeningPeriod(tomorrow, LocalTime.of(10, 0), LocalTime.of(11, 0)));
        storefrontRepository.save(storefront);

        assertThat(place(shop.storefront(), pizzaOrder(shop)).getStatusCode()).isEqualTo(HttpStatus.CONFLICT);

        Storefront inactive = storefrontRepository.findById(shop.storefront().getId()).orElseThrow();
        inactive.setActive(false);
        storefrontRepository.save(inactive);
        assertThat(place(shop.storefront(), pizzaOrder(shop)).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);

        Storefront unknown = new Storefront();
        unknown.setId(UUID.randomUUID());
        assertThat(place(unknown, pizzaOrder(shop)).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
    }

    @Test
    void whenMercadoPagoFailsTheOrderIsRemovedAndTheCustomerGets502() {
        Shop shop = connectedShop("mpdown");
        when(sellerClient.createOrder(anyString(), anyString(), anyMap())).thenThrow(new MercadoPagoApiException("down", 500));

        assertThat(place(shop.storefront(), pizzaOrder(shop)).getStatusCode()).isEqualTo(HttpStatus.BAD_GATEWAY);
        assertThat(ordersOf(shop.storefront())).isZero();
    }

    @Test
    void aCheckoutWithoutAnHttpsUrlIsRefused() {
        Shop shop = connectedShop("nohttps");
        when(sellerClient.createOrder(anyString(), anyString(), anyMap())).thenReturn(Map.of("id", "p", "checkout_url", "http://insecure.test/pay"));

        assertThat(place(shop.storefront(), pizzaOrder(shop)).getStatusCode().is5xxServerError()).isTrue();
        assertThat(ordersOf(shop.storefront())).isZero();
    }

    // ---- idempotency and limits ----

    @Test
    void aKeyIsGoodForOneOrderAndAnyReuseIsRefused() {
        Shop shop = connectedShop("idem");
        createUser("idem-user");
        String token = loginUser("idem-user");

        assertThat(place(shop.storefront(), pizzaOrder(shop), null, "key-1").getStatusCode()).isEqualTo(HttpStatus.CREATED);
        // Same key: a guest, another customer or a changed cart all get a 409 and never see the earlier checkout.
        ResponseEntity<String> again = place(shop.storefront(), pizzaOrder(shop), null, "key-1");
        assertThat(again.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(again.getBody()).doesNotContain("checkoutUrl");
        assertThat(place(shop.storefront(), pizzaOrder(shop), token, "key-1").getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(ordersOf(shop.storefront())).isEqualTo(1);
        verify(sellerClient, times(1)).createOrder(anyString(), anyString(), anyMap());

        assertThat(place(shop.storefront(), pizzaOrder(shop), null, "key-2").getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(ordersOf(shop.storefront())).isEqualTo(2);
        assertThat(place(shop.storefront(), pizzaOrder(shop), null, "x".repeat(81)).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    void aKeyWhoseCheckoutFailedCanBeTriedAgain() {
        Shop shop = connectedShop("idem-failed");
        when(sellerClient.createOrder(anyString(), anyString(), anyMap())).thenThrow(new MercadoPagoApiException("down", 500));
        assertThat(place(shop.storefront(), pizzaOrder(shop), null, "retry-key").getStatusCode()).isEqualTo(HttpStatus.BAD_GATEWAY);
        doReturn(Map.of("id", "ORD-2", "checkout_url", "https://mp.test/checkout")).when(sellerClient).createOrder(anyString(), anyString(), anyMap());
        assertThat(place(shop.storefront(), pizzaOrder(shop), null, "retry-key").getStatusCode()).isEqualTo(HttpStatus.CREATED);
    }

    @Test
    void concurrentSubmissionsOfOneKeyCreateOneOrder() throws Exception {
        Shop shop = connectedShop("idem-race");
        ExecutorService pool = Executors.newFixedThreadPool(6);
        try {
            List<Future<ResponseEntity<String>>> results = new ArrayList<>();
            for (int i = 0; i < 6; i++) {
                results.add(pool.submit(() -> place(shop.storefront(), pizzaOrder(shop), null, "race-key")));
            }
            int created = 0;
            for (Future<ResponseEntity<String>> result : results) {
                HttpStatus status = HttpStatus.valueOf(result.get().getStatusCode().value());
                assertThat(status).isIn(HttpStatus.CREATED, HttpStatus.CONFLICT);
                if (status == HttpStatus.CREATED) {
                    created++;
                }
            }
            assertThat(created).isGreaterThanOrEqualTo(1);
        } finally {
            pool.shutdownNow();
        }
        assertThat(ordersOf(shop.storefront())).isEqualTo(1);
        verify(sellerClient, times(1)).createOrder(anyString(), anyString(), anyMap());
    }

    /** The JDK client, because Apache's (behind TestRestTemplate) silently retries a 429 after its Retry-After. */
    private HttpResponse<String> rawPlace(Storefront storefront, String json, String bearer) {
        try {
            HttpRequest.Builder request = HttpRequest.newBuilder(URI.create(baseUrl() + "/discover/" + storefront.getId() + "/orders"))
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(json));
            if (bearer != null) {
                request.header("Authorization", "Bearer " + bearer);
            }
            return HttpClient.newHttpClient().send(request.build(), HttpResponse.BodyHandlers.ofString());
        } catch (IOException | InterruptedException e) {
            throw new IllegalStateException(e);
        }
    }

    private static String singleLineJson(UUID itemId, UUID optionId) {
        return "{\"lines\":[{\"itemId\":\"" + itemId + "\",\"optionIds\":[" + (optionId == null ? "" : "\"" + optionId + "\"") + "],\"quantity\":1}]}";
    }

    @Test
    void aStorefrontIsRateLimited() {
        Shop busy = connectedShop("ratelimit");
        // Fixed one-minute windows can split a burst, so go past two windows' worth of the 50/min limit.
        HttpResponse<String> limited = null;
        for (int i = 0; i < 101 && limited == null; i++) {
            // valid shape, unknown dish: rejected after the rate check, so every call spends a token
            HttpResponse<String> response = rawPlace(busy.storefront(), singleLineJson(UUID.randomUUID(), null), null);
            if (response.statusCode() == 429) {
                limited = response;
            }
        }
        assertThat(limited).isNotNull();
        assertThat(limited.headers().firstValue("Retry-After")).isPresent();
    }

    @Test
    void aSignedInCustomerCannotHoldManyUnpaidOrders() {
        Shop shop = connectedShop("pendingcap");
        createUser("pendingcap-user");
        String token = loginUser("pendingcap-user");
        String json = singleLineJson(shop.soda().id(), null);

        for (int i = 0; i < 3; i++) {
            assertThat(rawPlace(shop.storefront(), json, token).statusCode()).isEqualTo(201);
        }
        assertThat(rawPlace(shop.storefront(), json, token).statusCode()).isEqualTo(429);
        // a guest, and the same shop, are not affected by one customer's cap
        assertThat(rawPlace(shop.storefront(), json, null).statusCode()).isEqualTo(201);
    }

    // ---- notifications ----

    private ResponseEntity<Void> notify(String type, String resourceId, String sellerUserId, String secret) {
        String requestId = "req-" + UUID.randomUUID();
        String ts = "1700000000";
        HttpHeaders headers = jsonHeaders();
        headers.set("x-request-id", requestId);
        headers.set("x-signature", "ts=" + ts + ",v1=" + hmac(secret, "id:" + resourceId.toLowerCase() + ";request-id:" + requestId + ";ts:" + ts + ";"));
        Map<String, Object> body = new HashMap<>(Map.of("type", type, "data", Map.of("id", resourceId)));
        if (sellerUserId != null) {
            body.put("user_id", sellerUserId);
        }
        return restTemplate.exchange(baseUrl() + "/webhooks/mercadopago-orders", HttpMethod.POST, new HttpEntity<>(body, headers), Void.class);
    }

    private ResponseEntity<Void> notifyOrder(Shop shop, String mpOrderId) {
        return notify("order", mpOrderId, sellerOf(shop), ORDERS_SECRET);
    }

    private String sellerOf(Shop shop) {
        return connectionRepository.findById(shop.org().getId()).orElseThrow().getMpUserId();
    }

    private static String hmac(String secret, String manifest) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            return HexFormat.of().formatHex(mac.doFinal(manifest.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    /** Mercado Pago will answer a GET of this order id with this state. */
    private void mpOrderIs(String mpOrderId, UUID orderId, String status, String amount) {
        when(sellerClient.getOrder(anyString(), eq(mpOrderId))).thenReturn(Map.of(
            "id", mpOrderId, "external_reference", orderId.toString(), "status", status, "total_amount", amount, "currency", "ARS"));
    }

    private OrderStatus statusOf(UUID orderId) {
        return orderRepository.findById(orderId).orElseThrow().getStatus();
    }

    @Test
    void aProcessedOrderMarksItPaidOnceAndTheMerchantSeesTheSnapshot() {
        Shop shop = connectedShop("paid");
        CheckoutResponse checkout = placeOk(shop, pizzaOrder(shop));
        mpOrderIs("ORD-PAID", checkout.orderId(), "processed", "17700.00");

        assertThat(notifyOrder(shop, "ORD-PAID").getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(notifyOrder(shop, "ORD-PAID").getStatusCode()).isEqualTo(HttpStatus.OK);

        CustomerOrder order = orderRepository.findById(checkout.orderId()).orElseThrow();
        assertThat(order.getStatus()).isEqualTo(OrderStatus.PENDING);
        assertThat(order.getMpPaymentId()).isEqualTo("ORD-PAID");
        assertThat(order.getPaidAt()).isNotNull();
        assertThat(restTemplate.getForEntity(baseUrl() + "/discover/orders/" + checkout.orderId(), Map.class).getBody()).containsEntry("status", "PENDING");

        // the menu changes afterwards; the order keeps what was charged
        var pizza = menuItemRepository.findById(shop.pizza().id()).orElseThrow();
        pizza.setName("Pizza renombrada");
        pizza.setPrice(new BigDecimal("1.00"));
        menuItemRepository.save(pizza);

        String listing = admin(shop.admin(), HttpMethod.GET, "/orders", null, String.class).getBody();
        assertThat(listing).contains(checkout.orderId().toString(), "\"Pizza\"", "17700", "Grande", "Queso").doesNotContain("Pizza renombrada");
    }

    @Test
    void aTableNumberIsStoredAndShownOnTheOrder() {
        Shop shop = connectedShop("table");
        Map<String, Object> withTable = new HashMap<>(pizzaOrder(shop));
        withTable.put("tableNumber", 12);
        CheckoutResponse checkout = placeOk(shop, withTable);
        CheckoutResponse takeaway = placeOk(shop, pizzaOrder(shop));

        assertThat(orderRepository.findById(checkout.orderId()).orElseThrow().getTableNumber()).isEqualTo(12);
        assertThat(orderRepository.findById(takeaway.orderId()).orElseThrow().getTableNumber()).isNull();
        assertThat(restTemplate.getForEntity(baseUrl() + "/discover/orders/" + checkout.orderId(), Map.class).getBody()).containsEntry("tableNumber", 12);
    }

    @Test
    void aTableNumberOutOfRangeIsRejected() {
        Shop shop = connectedShop("tablerange");
        for (int bad : new int[] {0, -1, 1000}) {
            Map<String, Object> body = new HashMap<>(pizzaOrder(shop));
            body.put("tableNumber", bad);
            assertThat(place(shop.storefront(), body).getStatusCode()).as("table " + bad).isEqualTo(HttpStatus.BAD_REQUEST);
        }
        assertThat(ordersOf(shop.storefront())).isZero();
    }

    @Test
    void anOnlineStorefrontHasNoTables() {
        Shop shop = connectedShop("tableonline");
        Storefront storefront = shop.storefront();
        storefront.setOnline(true);
        storefrontRepository.save(storefront);
        Map<String, Object> body = new HashMap<>(pizzaOrder(shop));
        body.put("tableNumber", 3);

        assertThat(place(storefront, body).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(ordersOf(storefront)).isZero();
    }

    @Test
    void aLegacyPaymentNotificationStillWorks() {
        Shop shop = connectedShop("legacy");
        CheckoutResponse checkout = placeOk(shop, pizzaOrder(shop));
        when(sellerClient.getPayment(anyString(), eq("pay-1"))).thenReturn(Map.of(
            "external_reference", checkout.orderId().toString(), "status", "approved", "transaction_amount", new BigDecimal("17700.00"), "currency_id", "ARS"));

        assertThat(notify("payment", "pay-1", sellerOf(shop), ORDERS_SECRET).getStatusCode()).isEqualTo(HttpStatus.OK);

        assertThat(statusOf(checkout.orderId())).isEqualTo(OrderStatus.PENDING);
    }

    @Test
    void aForgedOrMissingSignatureIsRejectedAndChangesNothing() {
        Shop shop = connectedShop("badsig");
        CheckoutResponse checkout = placeOk(shop, pizzaOrder(shop));
        mpOrderIs("ORD-FORGED", checkout.orderId(), "processed", "17700.00");

        assertThat(notify("order", "ORD-FORGED", sellerOf(shop), "wrong-secret").getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        ResponseEntity<Void> unsigned = restTemplate.exchange(baseUrl() + "/webhooks/mercadopago-orders", HttpMethod.POST,
            new HttpEntity<>(Map.of("type", "order", "user_id", sellerOf(shop), "data", Map.of("id", "ORD-FORGED")), jsonHeaders()), Void.class);
        assertThat(unsigned.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);

        assertThat(statusOf(checkout.orderId())).isEqualTo(OrderStatus.PENDING_PAYMENT);
        verify(sellerClient, never()).getOrder(anyString(), anyString());
    }

    @Test
    void anOrderThatDoesNotMatchIsIgnored() {
        Shop shop = connectedShop("mismatch");
        CheckoutResponse checkout = placeOk(shop, pizzaOrder(shop));
        mpOrderIs("ORD-LOW", checkout.orderId(), "processed", "100.00");
        when(sellerClient.getOrder(anyString(), eq("ORD-USD"))).thenReturn(Map.of(
            "external_reference", checkout.orderId().toString(), "status", "processed", "total_amount", "17700.00", "currency", "USD"));
        when(sellerClient.getOrder(anyString(), eq("ORD-NOREF"))).thenReturn(Map.of("status", "processed", "total_amount", "17700.00", "currency", "ARS"));
        when(sellerClient.getOrder(anyString(), eq("ORD-JUNK"))).thenReturn(Map.of(
            "external_reference", "not-a-uuid", "status", "processed", "total_amount", "17700.00", "currency", "ARS"));

        for (String id : List.of("ORD-LOW", "ORD-USD", "ORD-NOREF", "ORD-JUNK")) {
            assertThat(notifyOrder(shop, id).getStatusCode()).isEqualTo(HttpStatus.OK);
        }

        assertThat(statusOf(checkout.orderId())).isEqualTo(OrderStatus.PENDING_PAYMENT);
    }

    @Test
    void aMerchantCannotMarkAnotherMerchantsOrderPaid() {
        Shop victim = connectedShop("victim");
        Shop attacker = connectedShop("attacker");
        CheckoutResponse checkout = placeOk(victim, pizzaOrder(victim));
        // the attacker's own (genuinely signed) notification claims an order that references the victim's
        mpOrderIs("ORD-STOLEN", checkout.orderId(), "processed", "17700.00");

        assertThat(notifyOrder(attacker, "ORD-STOLEN").getStatusCode()).isEqualTo(HttpStatus.OK);

        assertThat(statusOf(checkout.orderId())).isEqualTo(OrderStatus.PENDING_PAYMENT);
    }

    @Test
    void anUnknownSellerOrMissingSellerIsIgnored() {
        Shop shop = connectedShop("noseller");
        CheckoutResponse checkout = placeOk(shop, pizzaOrder(shop));
        mpOrderIs("ORD-X", checkout.orderId(), "processed", "17700.00");

        assertThat(notify("order", "ORD-X", "999999999", ORDERS_SECRET).getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(notify("order", "ORD-X", null, ORDERS_SECRET).getStatusCode()).isEqualTo(HttpStatus.OK);

        assertThat(statusOf(checkout.orderId())).isEqualTo(OrderStatus.PENDING_PAYMENT);
        verify(sellerClient, never()).getOrder(anyString(), anyString());
    }

    @Test
    void unpaidStatesAndOtherTopicsDoNothing() {
        Shop shop = connectedShop("nopay");
        CheckoutResponse checkout = placeOk(shop, pizzaOrder(shop));
        for (String status : List.of("created", "failed", "canceled", "action_required", "processing")) {
            mpOrderIs("ORD-" + status, checkout.orderId(), status, "17700.00");
            assertThat(notifyOrder(shop, "ORD-" + status).getStatusCode()).isEqualTo(HttpStatus.OK);
        }
        assertThat(notify("claims", "claim-1", sellerOf(shop), ORDERS_SECRET).getStatusCode()).isEqualTo(HttpStatus.OK);

        assertThat(statusOf(checkout.orderId())).isEqualTo(OrderStatus.PENDING_PAYMENT);
    }

    @Test
    void aRefundMarksAPaidOrderRefundedButNeverAnUnpaidOne() {
        Shop shop = connectedShop("refund");
        CheckoutResponse paid = placeOk(shop, pizzaOrder(shop));
        CheckoutResponse unpaid = placeOk(shop, pizzaOrder(shop));
        mpOrderIs("ORD-OK", paid.orderId(), "processed", "17700.00");
        notifyOrder(shop, "ORD-OK");

        mpOrderIs("ORD-OK", paid.orderId(), "refunded", "17700.00");
        mpOrderIs("ORD-GHOST", unpaid.orderId(), "refunded", "17700.00");
        notifyOrder(shop, "ORD-OK");
        notifyOrder(shop, "ORD-GHOST");

        assertThat(statusOf(paid.orderId())).isEqualTo(OrderStatus.REFUNDED);
        assertThat(statusOf(unpaid.orderId())).isEqualTo(OrderStatus.PENDING_PAYMENT);
    }

    @Test
    void aConfirmedOrderIsStillPaidItIsListedAndCanBeRefunded() {
        Shop shop = connectedShop("confirmed");
        CheckoutResponse checkout = placeOk(shop, pizzaOrder(shop));
        mpOrderIs("ORD-C", checkout.orderId(), "processed", "17700.00");
        notifyOrder(shop, "ORD-C");
        var order = orderRepository.findById(checkout.orderId()).orElseThrow();
        order.setStatus(OrderStatus.CONFIRMED);
        orderRepository.save(order);

        assertThat(admin(shop.admin(), HttpMethod.GET, "/orders", null, String.class).getBody()).contains(checkout.orderId().toString(), "CONFIRMED");

        notifyOrder(shop, "ORD-C");
        assertThat(statusOf(checkout.orderId())).as("a repeated payment notification leaves it confirmed").isEqualTo(OrderStatus.CONFIRMED);

        mpOrderIs("ORD-C", checkout.orderId(), "refunded", "17700.00");
        notifyOrder(shop, "ORD-C");
        assertThat(statusOf(checkout.orderId())).isEqualTo(OrderStatus.REFUNDED);
    }

    /** An order row placed straight in the database, for storefronts that have no menu of their own in the test. */
    private CustomerOrder insertOrder(Storefront storefront, OrderStatus status) {
        CustomerOrder order = new CustomerOrder();
        order.setId(UUID.randomUUID());
        order.setStorefrontId(storefront.getId());
        order.setOrganizationId(storefront.getOrganization().getId());
        order.setStatus(status);
        order.setTotal(new BigDecimal("100.00"));
        order.setCurrency("ARS");
        OffsetDateTime now = OffsetDateTime.now();
        order.setCreatedAt(now);
        order.setUpdatedAt(now);
        order.setExpiresAt(now.plusMinutes(30));
        return orderRepository.save(order);
    }

    private ResponseEntity<String> get(String token, String path) {
        return admin(token, HttpMethod.GET, path, null, String.class);
    }

    @Test
    void staffConsultOrdersScopedToTheirRoleAndOrganization() {
        Shop shop = connectedShop("staffview");
        Shop other = connectedShop("staffview-other");
        Storefront second = newStorefront(shop.org(), "Second");
        createEmployee("ord-cashier-staffview", PW, StaffRole.CASHIER, shop.org(), shop.storefront());
        String cashier = loginEmployee("ord-cashier-staffview", PW, shop.org().getId());

        CustomerOrder pending = insertOrder(shop.storefront(), OrderStatus.PENDING);
        CustomerOrder confirmed = insertOrder(shop.storefront(), OrderStatus.CONFIRMED);
        CustomerOrder refunded = insertOrder(shop.storefront(), OrderStatus.REFUNDED);
        CustomerOrder unpaid = insertOrder(shop.storefront(), OrderStatus.PENDING_PAYMENT);
        CustomerOrder expired = insertOrder(shop.storefront(), OrderStatus.EXPIRED);
        CustomerOrder elsewhere = insertOrder(second, OrderStatus.PENDING);
        CustomerOrder foreign = insertOrder(other.storefront(), OrderStatus.PENDING);

        // a cashier sees the paid orders of their own storefront only
        String mine = get(cashier, "/orders").getBody();
        assertThat(mine).contains(pending.getId().toString(), confirmed.getId().toString(), refunded.getId().toString());
        assertThat(mine).doesNotContain(unpaid.getId().toString(), expired.getId().toString(), elsewhere.getId().toString(), foreign.getId().toString());
        assertThat(get(cashier, "/orders?status=CONFIRMED").getBody()).contains(confirmed.getId().toString()).doesNotContain(pending.getId().toString());
        assertThat(get(cashier, "/orders?status=PENDING_PAYMENT").getBody()).contains(unpaid.getId().toString()).doesNotContain(pending.getId().toString(), elsewhere.getId().toString());
        assertThat(get(cashier, "/orders?status=EXPIRED").getBody()).contains(expired.getId().toString());
        assertThat(get(cashier, "/orders?status=NOPE").getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);

        // a cashier cannot widen the scope
        assertThat(get(cashier, "/orders?storefrontId=" + shop.storefront().getId()).getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(get(cashier, "/orders?storefrontId=" + second.getId()).getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(get(cashier, "/orders/" + elsewhere.getId()).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);

        // an admin sees the organization, and can narrow to a storefront; never another organization
        String all = get(shop.admin(), "/orders").getBody();
        assertThat(all).contains(pending.getId().toString(), elsewhere.getId().toString()).doesNotContain(foreign.getId().toString(), unpaid.getId().toString());
        String narrowed = get(shop.admin(), "/orders?storefrontId=" + second.getId()).getBody();
        assertThat(narrowed).contains(elsewhere.getId().toString()).doesNotContain(pending.getId().toString());
        assertThat(get(shop.admin(), "/orders?storefrontId=" + other.storefront().getId()).getBody()).doesNotContain(foreign.getId().toString());

        // single order: any status when in scope, a plain 404 otherwise
        assertThat(get(cashier, "/orders/" + pending.getId()).getBody()).contains(pending.getId().toString(), "PENDING");
        assertThat(get(shop.admin(), "/orders/" + elsewhere.getId()).getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(get(shop.admin(), "/orders/" + foreign.getId()).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(get(cashier, "/orders/" + unpaid.getId()).getBody()).contains(unpaid.getId().toString(), "PENDING_PAYMENT");
        assertThat(get(shop.admin(), "/orders/" + expired.getId()).getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(get(cashier, "/orders/" + UUID.randomUUID()).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
    }

    @Test
    void ordersRequireStaffAuthentication() {
        Shop shop = connectedShop("staffanon");
        CustomerOrder order = insertOrder(shop.storefront(), OrderStatus.PENDING);

        assertThat(restTemplate.getForEntity(baseUrl() + "/orders", String.class).getStatusCode().is4xxClientError()).isTrue();
        assertThat(restTemplate.getForEntity(baseUrl() + "/orders/" + order.getId(), String.class).getStatusCode().is4xxClientError()).isTrue();
    }

    @Test
    void aSecondConfirmationOnAPaidOrderDoesNotReplaceTheFirst() {
        Shop shop = connectedShop("double");
        CheckoutResponse checkout = placeOk(shop, pizzaOrder(shop));
        mpOrderIs("ORD-A", checkout.orderId(), "processed", "17700.00");
        mpOrderIs("ORD-B", checkout.orderId(), "processed", "17700.00");

        notifyOrder(shop, "ORD-A");
        notifyOrder(shop, "ORD-B");

        assertThat(orderRepository.findById(checkout.orderId()).orElseThrow().getMpPaymentId()).isEqualTo("ORD-A");
    }

    @Test
    void unpaidOrdersExpireButAPaymentThatArrivesLateStillCounts() {
        Shop shop = connectedShop("expire");
        CheckoutResponse checkout = placeOk(shop, pizzaOrder(shop));
        CheckoutResponse fresh = placeOk(shop, pizzaOrder(shop));
        CustomerOrder stale = orderRepository.findById(checkout.orderId()).orElseThrow();
        stale.setExpiresAt(OffsetDateTime.now().minusMinutes(1));
        orderRepository.save(stale);

        paymentService.expireUnpaidOrders();

        assertThat(statusOf(checkout.orderId())).isEqualTo(OrderStatus.EXPIRED);
        assertThat(statusOf(fresh.orderId())).isEqualTo(OrderStatus.PENDING_PAYMENT);

        mpOrderIs("ORD-LATE", checkout.orderId(), "processed", "17700.00");
        notifyOrder(shop, "ORD-LATE");
        assertThat(statusOf(checkout.orderId())).isEqualTo(OrderStatus.PENDING);
    }

    // ---- who can read orders ----

    @Test
    void theStaffListIsScopedToTheOwnOrganization() {
        Shop mine = connectedShop("scope-a");
        Shop theirs = connectedShop("scope-b");
        CheckoutResponse order = placeOk(mine, pizzaOrder(mine));
        mpOrderIs("ORD-SCOPE", order.orderId(), "processed", "17700.00");
        notifyOrder(mine, "ORD-SCOPE");
        createEmployee("ord-cashier-scope", PW, StaffRole.CASHIER, mine.org(), mine.storefront());
        String cashier = loginEmployee("ord-cashier-scope", PW, mine.org().getId());

        assertThat(admin(mine.admin(), HttpMethod.GET, "/orders", null, String.class).getBody()).contains(order.orderId().toString());
        assertThat(admin(theirs.admin(), HttpMethod.GET, "/orders", null, String.class).getBody()).doesNotContain(order.orderId().toString());
        assertThat(admin(cashier, HttpMethod.GET, "/orders", null, String.class).getBody()).contains(order.orderId().toString());
        assertThat(restTemplate.getForEntity(baseUrl() + "/orders", String.class).getStatusCode().is4xxClientError()).isTrue();
    }

    @Test
    void anUnknownOrderIs404AndOnlyPaidOrdersAreListed() {
        Shop shop = connectedShop("listing");
        CheckoutResponse pending = placeOk(shop, pizzaOrder(shop));

        assertThat(restTemplate.getForEntity(baseUrl() + "/discover/orders/" + UUID.randomUUID(), String.class).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(admin(shop.admin(), HttpMethod.GET, "/orders", null, String.class).getBody()).doesNotContain(pending.orderId().toString());
    }
}
