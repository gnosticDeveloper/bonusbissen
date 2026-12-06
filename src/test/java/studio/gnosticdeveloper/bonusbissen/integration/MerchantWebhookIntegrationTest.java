package studio.gnosticdeveloper.bonusbissen.integration;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse;
import java.net.http.HttpResponse.BodyHandlers;
import tools.jackson.databind.ObjectMapper;
import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;
import studio.gnosticdeveloper.bonusbissen.dto.request.ClaimRewardRequest;
import studio.gnosticdeveloper.bonusbissen.dto.response.PointsSummaryResponse;
import studio.gnosticdeveloper.bonusbissen.dto.response.PointsSummaryResponse.Membership;
import studio.gnosticdeveloper.bonusbissen.entity.Reward;
import studio.gnosticdeveloper.bonusbissen.service.PointExpirationWorker;
import studio.gnosticdeveloper.bonusbissen.entity.StaffRole;
import studio.gnosticdeveloper.bonusbissen.entity.Storefront;
import studio.gnosticdeveloper.bonusbissen.entity.User;
import studio.gnosticdeveloper.bonusbissen.merchant.IntegrationCreateRequest;
import studio.gnosticdeveloper.bonusbissen.merchant.IntegrationResponse;
import studio.gnosticdeveloper.bonusbissen.merchant.MerchantSignatureVerifier;
import studio.gnosticdeveloper.bonusbissen.entity.UserPointProgram;
import studio.gnosticdeveloper.bonusbissen.repository.UserPointProgramRepository;

/** Real security chain, real HMAC, real DB: the merchant webhook is reachable without a JWT and credits exactly once. */
@TestPropertySource(properties = "app.merchant.encryption-key=MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=")
class MerchantWebhookIntegrationTest extends AbstractIntegrationTest {

    private static final String WEBHOOK = "/webhooks/merchant";

    @Autowired
    private UserPointProgramRepository userPointProgramRepository;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private PointExpirationWorker expirationWorker;

    private IntegrationResponse integration;
    private Storefront onlineStorefront;
    private String adminToken;

    @BeforeEach
    void createIntegration() {
        String adminName = "merchant-admin-" + UUID.randomUUID().toString().substring(0, 8);
        createEmployee(adminName, "pw-12345678", StaffRole.ADMIN);
        adminToken = loginEmployee(adminName, "pw-12345678");
        onlineStorefront = new Storefront();
        onlineStorefront.setOrganization(defaultOrganization());
        onlineStorefront.setName("Tienda online " + UUID.randomUUID().toString().substring(0, 8));
        onlineStorefront.setOnline(true);
        onlineStorefront.setPointProgram(defaultProgram());
        onlineStorefront = storefrontRepository.save(onlineStorefront);
        ResponseEntity<IntegrationResponse> created = restTemplate.exchange(
            baseUrl() + "/integrations",
            HttpMethod.POST,
            authed(adminToken, new IntegrationCreateRequest("Tienda Test", onlineStorefront.getId(), new BigDecimal("0.01"), "ars")),
            IntegrationResponse.class
        );
        assertThat(created.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        integration = created.getBody();
    }

    private ResponseEntity<String> post(String secret, String keyId, String timestamp, String body) {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.set("X-BB-Key-Id", keyId);
        headers.set("X-BB-Timestamp", timestamp);
        headers.set("X-BB-Signature", MerchantSignatureVerifier.sign(secret, timestamp, body));
        return restTemplate.exchange(baseUrl() + WEBHOOK, HttpMethod.POST, new HttpEntity<>(body, headers), String.class);
    }

    private ResponseEntity<String> postValid(String orderId, String identifier, String amount) {
        String body = "{\"orderId\":\"" + orderId + "\",\"identifier\":\"" + identifier + "\",\"amount\":" + amount + ",\"currency\":\"ARS\"}";
        return post(integration.secret(), integration.keyId(), String.valueOf(Instant.now().getEpochSecond()), body);
    }

    private long totalPoints(String usernameKey) {
        PointsSummaryResponse summary = restTemplate
            .exchange(baseUrl() + "/exchanges/summary", HttpMethod.GET, authed(loginUser(usernameKey)), PointsSummaryResponse.class)
            .getBody();
        return summary.memberships().stream().mapToLong(Membership::points).sum();
    }

    private static String json(String status, int points) {
        return "{\"status\":\"" + status + "\",\"points\":" + points + "}";
    }


    /** {@code amount} / {@code refundId} null leave those fields out of the body: a full refund, no refund id. */
    private ResponseEntity<String> postRefund(String orderId, String amount, String refundId) {
        StringBuilder body = new StringBuilder("{\"event\":\"refund\",\"orderId\":\"" + orderId + "\"");
        if (amount != null) {
            body.append(",\"amount\":").append(amount).append(",\"currency\":\"ARS\"");
        }
        if (refundId != null) {
            body.append(",\"refundId\":\"").append(refundId).append("\"");
        }
        body.append("}");
        return post(integration.secret(), integration.keyId(), String.valueOf(Instant.now().getEpochSecond()), body.toString());
    }

    /** The raw ledger sum, which -- unlike the customer summary -- shows a negative balance. */
    private long ledger(User user) {
        return jdbc.queryForObject(
            "select coalesce(sum(points), 0) from point_transactions where user_id = ? and point_program_id = ?",
            Long.class, user.getId(), defaultProgram().getId()
        );
    }

    private String uniqueName(String prefix) {
        return prefix + UUID.randomUUID().toString().substring(0, 8);
    }

    /** A plain JDK client: the one behind TestRestTemplate honors Retry-After and retries a 429 by itself. */
    private HttpResponse<String> postNoRetry(String secret, String keyId, String body) throws Exception {
        String timestamp = String.valueOf(Instant.now().getEpochSecond());
        HttpRequest request = HttpRequest.newBuilder(URI.create(baseUrl() + WEBHOOK))
            .header("Content-Type", "application/json")
            .header("X-BB-Key-Id", keyId)
            .header("X-BB-Timestamp", timestamp)
            .header("X-BB-Signature", MerchantSignatureVerifier.sign(secret, timestamp, body))
            .POST(BodyPublishers.ofString(body))
            .build();
        return HttpClient.newHttpClient().send(request, BodyHandlers.ofString());
    }

    private static String batchBody(String... orders) {
        return "{\"orders\":[" + String.join(",", orders) + "]}";
    }

    private ResponseEntity<String> postBatch(String... orders) {
        String body = "{\"orders\":[" + String.join(",", orders) + "]}";
        return post(integration.secret(), integration.keyId(), String.valueOf(Instant.now().getEpochSecond()), body);
    }

    private static String order(String orderId, String identifier, String amount) {
        return "{\"orderId\":\"" + orderId + "\",\"identifier\":\"" + identifier + "\",\"amount\":" + amount + ",\"currency\":\"ARS\"}";
    }

    private long purchasesRecorded() {
        return jdbc.queryForObject("select count(*) from online_purchases where integration_id = ?", Long.class, integration.id());
    }

    @Test
    void batchAnswersEachOrderOnItsOwnAndOneBadOrderDoesNotSinkTheRest() throws Exception {
        String a = uniqueName("shopper");
        String b = uniqueName("shopper");
        createUser(a);
        createUser(b);
        postValid("b-old", a, "10000"); // credited before the batch, to refund and to repeat inside it

        ResponseEntity<String> response = postBatch(
            order("b-1", a, "10000"),
            order("b-2", "nobody-" + UUID.randomUUID(), "5000"),
            order("b-old", a, "10000"),
            order("b-3", b, "-5"),
            "{\"event\":\"refund\",\"orderId\":\"b-old\"}",
            "\"not an order\"",
            order("b-4", b, "20000")
        );

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        var body = new ObjectMapper().readTree(response.getBody());
        assertThat(body.get("processed").asInt()).isEqualTo(7);
        assertThat(body.get("ignored").asInt()).isZero();
        var results = body.get("results");
        assertThat(results.get(0).get("status").asString()).isEqualTo("CREDITED");
        assertThat(results.get(0).get("points").asInt()).isEqualTo(100);
        assertThat(results.get(1).get("status").asString()).isEqualTo("UNMATCHED");
        assertThat(results.get(2).get("status").asString()).isEqualTo("DUPLICATE");
        assertThat(results.get(3).get("status").asString()).isEqualTo("REJECTED");
        assertThat(results.get(3).get("orderId").asString()).isEqualTo("b-3");
        assertThat(results.get(3).get("error").asString()).isNotBlank();
        assertThat(results.get(4).get("event").asString()).isEqualTo("refund");
        assertThat(results.get(4).get("status").asString()).isEqualTo("REFUNDED");
        assertThat(results.get(5).get("status").asString()).isEqualTo("REJECTED");
        assertThat(results.get(6).get("status").asString()).isEqualTo("CREDITED");
        assertThat(totalPoints(a)).isEqualTo(100); // b-old taken back, b-1 credited
        assertThat(totalPoints(b)).isEqualTo(200);
    }

    @Test
    void batchOnlyTakesTheFirst300OrdersAndCountsTheRestAsIgnored() throws Exception {
        String name = uniqueName("shopper");
        createUser(name);
        String[] orders = new String[302];
        for (int i = 0; i < orders.length; i++) {
            orders[i] = order("many-" + i, name, "100");
        }

        ResponseEntity<String> response = postBatch(orders);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        var body = new ObjectMapper().readTree(response.getBody());
        assertThat(body.get("processed").asInt()).isEqualTo(300);
        assertThat(body.get("ignored").asInt()).isEqualTo(2);
        assertThat(body.get("results").size()).isEqualTo(300);
        assertThat(purchasesRecorded()).isEqualTo(300);
        assertThat(postValid("many-301", name, "100").getBody()).isEqualTo(json("CREDITED", 1)); // never seen, so not a duplicate
    }

    @Test
    void retriedBatchIsIdempotent() {
        String name = uniqueName("shopper");
        createUser(name);
        postBatch(order("r-1", name, "10000"), order("r-2", name, "10000"));

        ResponseEntity<String> again = postBatch(order("r-1", name, "10000"), order("r-2", name, "10000"));

        assertThat(again.getBody()).contains("DUPLICATE").doesNotContain("CREDITED");
        assertThat(totalPoints(name)).isEqualTo(200);
    }

    @Test
    void emptyBatchIsRejected() {
        assertThat(postBatch().getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    void singleOrderRequestsKeepWorkingExactlyAsBefore() {
        String name = uniqueName("shopper");
        createUser(name);

        assertThat(postValid("s-1", name, "10000").getBody()).isEqualTo(json("CREDITED", 100));
        assertThat(postRefund("unknown-order", null, null).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
    }

    @Test
    void integrationOverItsRateLimitGets429WithRetryAfterAndNothingIsProcessed() throws Exception {
        String name = uniqueName("shopper");
        createUser(name);
        jdbc.update("update merchant_integrations set rate_limit_per_minute = 3 where id = ?", integration.id());

        assertThat(postNoRetry(integration.secret(), integration.keyId(), batchBody(order("rl-1", name, "10000"), order("rl-2", name, "10000"))).statusCode()).isEqualTo(200);
        var blocked = postNoRetry(integration.secret(), integration.keyId(), batchBody(order("rl-3", name, "10000"), order("rl-4", name, "10000"))); // 1 left, costs 2

        assertThat(blocked.statusCode()).isEqualTo(429);
        assertThat(blocked.headers().firstValue("Retry-After")).isPresent();
        assertThat(blocked.body()).isEqualTo(json("RATE_LIMITED", 0));
        assertThat(purchasesRecorded()).isEqualTo(2);
        var single = postNoRetry(integration.secret(), integration.keyId(), order("rl-5", name, "10000")); // the refused batch took nothing
        assertThat(single.statusCode()).isEqualTo(200);
    }

    @Test
    void oneIntegrationBeingLimitedDoesNotAffectAnother() throws Exception {
        String name = uniqueName("shopper");
        createUser(name);
        jdbc.update("update merchant_integrations set rate_limit_per_minute = 1 where id = ?", integration.id());
        assertThat(postNoRetry(integration.secret(), integration.keyId(), order("lim-1", name, "10000")).statusCode()).isEqualTo(200);
        assertThat(postNoRetry(integration.secret(), integration.keyId(), order("lim-2", name, "10000")).statusCode()).isEqualTo(429);

        ResponseEntity<IntegrationResponse> other = restTemplate.exchange(
            baseUrl() + "/integrations", HttpMethod.POST,
            authed(adminToken, new IntegrationCreateRequest("Otra", onlineStorefront.getId(), new BigDecimal("0.01"), "ARS")),
            IntegrationResponse.class
        );
        var fromOther = postNoRetry(other.getBody().secret(), other.getBody().keyId(), order("lim-3", name, "10000"));

        assertThat(fromOther.statusCode()).isEqualTo(200);
    }

    @Test
    void creditsPointsAndJoinsTheShopperToTheProgram() {
        String name = uniqueName("shopper");
        User user = createUser(name);
        assertThat(userPointProgramRepository.existsByUser_IdAndPointProgram_Id(user.getId(), defaultProgram().getId())).isFalse();

        ResponseEntity<String> response = postValid("order-1", name, "12500.50");

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).isEqualTo(json("CREDITED", 125));
        assertThat(userPointProgramRepository.existsByUser_IdAndPointProgram_Id(user.getId(), defaultProgram().getId())).isTrue();
        assertThat(totalPoints(name)).isEqualTo(125);
    }

    @Test
    void shopperIsJoinedThroughTheIntegrationsOnlineStorefront() {
        String name = uniqueName("shopper");
        User user = createUser(name);

        postValid("order-sf", name, "1000");

        UserPointProgram membership = userPointProgramRepository.findAll().stream()
            .filter(m -> m.getUser().getId().equals(user.getId()))
            .findFirst().orElseThrow();
        assertThat(membership.getStorefront().getId()).isEqualTo(onlineStorefront.getId());
    }

    @Test
    void integrationRequiresAnOnlineStorefrontWithAProgram() {
        ResponseEntity<String> physical = restTemplate.exchange(
            baseUrl() + "/integrations", HttpMethod.POST,
            authed(adminToken, new IntegrationCreateRequest("Fisica", defaultStorefront().getId(), new BigDecimal("0.01"), "ARS")),
            String.class
        );
        assertThat(physical.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);

        Storefront noProgram = new Storefront();
        noProgram.setOrganization(defaultOrganization());
        noProgram.setName("Sin programa " + UUID.randomUUID().toString().substring(0, 8));
        noProgram.setOnline(true);
        noProgram = storefrontRepository.save(noProgram);
        ResponseEntity<String> missingProgram = restTemplate.exchange(
            baseUrl() + "/integrations", HttpMethod.POST,
            authed(adminToken, new IntegrationCreateRequest("Sin programa", noProgram.getId(), new BigDecimal("0.01"), "ARS")),
            String.class
        );
        assertThat(missingProgram.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);

        ResponseEntity<String> unknown = restTemplate.exchange(
            baseUrl() + "/integrations", HttpMethod.POST,
            authed(adminToken, new IntegrationCreateRequest("Desconocida", UUID.randomUUID(), new BigDecimal("0.01"), "ARS")),
            String.class
        );
        assertThat(unknown.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
    }

    @Test
    void retriedOrderIsCreditedOnlyOnce() {
        String name = uniqueName("shopper");
        createUser(name);

        postValid("order-dup", name, "1000");
        ResponseEntity<String> retry = postValid("order-dup", name, "1000");

        assertThat(retry.getBody()).isEqualTo(json("DUPLICATE", 10));
        assertThat(totalPoints(name)).isEqualTo(10);
    }

    @Test
    void unknownIdentifierIsUnmatchedAndNothingIsRecorded() {
        ResponseEntity<String> response = postValid("order-x", "nobody-" + UUID.randomUUID(), "1000");

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).isEqualTo(json("UNMATCHED", 0));
    }

    @Test
    void emailMatchesOnlyVerifiedAccounts() {
        String name = uniqueName("emailer");
        User user = createUser(name);
        String email = name + "@example.com";
        user.setEmail(email);
        userRepository.save(user);

        assertThat(postValid("order-e1", email.toUpperCase(), "1000").getBody()).isEqualTo(json("UNMATCHED", 0));

        user.setEmailVerified(true);
        userRepository.save(user);
        assertThat(postValid("order-e2", email.toUpperCase(), "1000").getBody()).isEqualTo(json("CREDITED", 10));
    }

    @Test
    void amountTooSmallForAPointIsAcknowledgedWithZero() {
        String name = uniqueName("shopper");
        createUser(name);

        assertThat(postValid("order-tiny", name, "50").getBody()).isEqualTo(json("CREDITED", 0));
        assertThat(totalPoints(name)).isZero();
    }

    @Test
    void rejectsBadSignatureUnknownKeyStaleTimestampAndRevokedKey() {
        String name = uniqueName("shopper");
        createUser(name);
        String now = String.valueOf(Instant.now().getEpochSecond());
        String body = "{\"orderId\":\"o\",\"identifier\":\"" + name + "\",\"amount\":1000,\"currency\":\"ARS\"}";

        assertThat(post("wrong-secret", integration.keyId(), now, body).getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(post(integration.secret(), "bbk_unknown", now, body).getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        String stale = String.valueOf(Instant.now().getEpochSecond() - 3600);
        assertThat(post(integration.secret(), integration.keyId(), stale, body).getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);

        // A body altered after signing no longer matches.
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.set("X-BB-Key-Id", integration.keyId());
        headers.set("X-BB-Timestamp", now);
        headers.set("X-BB-Signature", MerchantSignatureVerifier.sign(integration.secret(), now, body));
        ResponseEntity<String> tampered = restTemplate.exchange(
            baseUrl() + WEBHOOK, HttpMethod.POST, new HttpEntity<>(body.replace("1000", "9999999"), headers), String.class
        );
        assertThat(tampered.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);

        ResponseEntity<Void> revoked = restTemplate.exchange(
            baseUrl() + "/integrations/" + integration.id(), HttpMethod.DELETE, authed(adminToken), Void.class
        );
        assertThat(revoked.getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
        assertThat(postValid("order-after-revoke", name, "1000").getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(totalPoints(name)).isZero();
    }

    @Test
    void unknownSourceIsRejectedLikeAnyUnauthenticatedSender() {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        ResponseEntity<String> response = restTemplate.exchange(
            baseUrl() + "/webhooks/not-a-source", HttpMethod.POST, new HttpEntity<>("{}", headers), String.class
        );
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void currencyMismatchIsRejected() {
        String name = uniqueName("shopper");
        createUser(name);
        String body = "{\"orderId\":\"o-usd\",\"identifier\":\"" + name + "\",\"amount\":1000,\"currency\":\"USD\"}";

        ResponseEntity<String> response = post(integration.secret(), integration.keyId(), String.valueOf(Instant.now().getEpochSecond()), body);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    void secretIsOnlyShownAtCreationAndOnlyAdminsManageIntegrations() {
        assertThat(integration.secret()).startsWith("bbs_");
        assertThat(integration.secretHint()).isEqualTo(integration.secret().substring(integration.secret().length() - 4));

        ResponseEntity<List<IntegrationResponse>> listed = restTemplate.exchange(
            baseUrl() + "/integrations", HttpMethod.GET, authed(adminToken),
            new ParameterizedTypeReference<>() {}
        );
        assertThat(listed.getBody()).anyMatch(i -> i.id().equals(integration.id()));
        assertThat(listed.getBody()).allMatch(i -> i.secret() == null);
        assertThat(listed.getBody()).filteredOn(i -> i.id().equals(integration.id()))
            .singleElement().satisfies(i -> assertThat(i.secretHint()).isEqualTo(integration.secretHint()));

        String cashierName = uniqueName("cashier");
        createEmployee(cashierName, "pw-12345678", StaffRole.CASHIER);
        ResponseEntity<String> forbidden = restTemplate.exchange(
            baseUrl() + "/integrations", HttpMethod.GET, authed(loginEmployee(cashierName, "pw-12345678")), String.class
        );
        assertThat(forbidden.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
    }

    @Test
    void fullRefundTakesTheGrantBackOnceAndIsTraced() {
        String name = uniqueName("shopper");
        User user = createUser(name);
        postValid("order-r1", name, "12500.50");

        ResponseEntity<String> refund = postRefund("order-r1", null, null);

        assertThat(refund.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(refund.getBody()).isEqualTo(json("REFUNDED", 125));
        assertThat(ledger(user)).isZero();
        assertThat(postRefund("order-r1", null, null).getBody()).isEqualTo(json("DUPLICATE", 0));
        assertThat(ledger(user)).isZero();
        assertThat(jdbc.queryForObject(
            "select count(*) from traceability_logs where operation_type = 'online_purchase_refund' and originating_user_id = ?", Integer.class, user.getId()
        )).isEqualTo(1);
    }

    @Test
    void partialRefundsTakeBackProportionallyAndRetriesWithTheSameRefundIdAreNoOps() {
        String name = uniqueName("shopper");
        User user = createUser(name);
        postValid("order-r2", name, "10000");

        assertThat(postRefund("order-r2", "2500", "ref-1").getBody()).isEqualTo(json("REFUNDED", 25));
        assertThat(postRefund("order-r2", "2500", "ref-1").getBody()).isEqualTo(json("DUPLICATE", 25));
        assertThat(ledger(user)).isEqualTo(75);
        assertThat(postRefund("order-r2", "2500", "ref-2").getBody()).isEqualTo(json("REFUNDED", 25));
        assertThat(ledger(user)).isEqualTo(50);
        // No amount: whatever is left.
        assertThat(postRefund("order-r2", null, null).getBody()).isEqualTo(json("REFUNDED", 50));
        assertThat(ledger(user)).isZero();
    }

    @Test
    void partialRefundsRoundDownButTheLastOneLandsOnTheExactTotal() {
        String name = uniqueName("shopper");
        User user = createUser(name);
        postValid("order-r3", name, "1000"); // 10 points

        // 3 x 333.33 would each be 3.33 points; cumulative flooring gives 3, 3, then the rest.
        assertThat(postRefund("order-r3", "333.33", "a").getBody()).isEqualTo(json("REFUNDED", 3));
        assertThat(postRefund("order-r3", "333.33", "b").getBody()).isEqualTo(json("REFUNDED", 3));
        assertThat(postRefund("order-r3", null, null).getBody()).isEqualTo(json("REFUNDED", 4));
        assertThat(ledger(user)).isZero();
    }

    @Test
    void refundingMoreThanIsLeftIsRejectedAndTakesNothing() {
        String name = uniqueName("shopper");
        User user = createUser(name);
        postValid("order-r4", name, "10000");

        assertThat(postRefund("order-r4", "10000.01", "over").getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(ledger(user)).isEqualTo(100);

        // Over what is left after an earlier refund, too -- not only over the original amount.
        assertThat(postRefund("order-r4", "6000", "a").getBody()).isEqualTo(json("REFUNDED", 60));
        assertThat(postRefund("order-r4", "4000.01", "b").getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(ledger(user)).isEqualTo(40);
        // Exactly what is left is fine.
        assertThat(postRefund("order-r4", "4000", "c").getBody()).isEqualTo(json("REFUNDED", 40));
        assertThat(ledger(user)).isZero();
        // Fully refunded: another refund with an amount is an over-refund, not a quiet DUPLICATE; a true repeat still is one.
        assertThat(postRefund("order-r4", "1", "d").getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(postRefund("order-r4", "4000", "c").getBody()).isEqualTo(json("DUPLICATE", 40));
        assertThat(ledger(user)).isZero();
    }

    @Test
    void partialRefundWithoutARefundIdIsRejectedSoReplaysCannotDrainTheOrder() {
        String name = uniqueName("shopper");
        User user = createUser(name);
        postValid("order-r9", name, "10000");

        assertThat(postRefund("order-r9", "1000", null).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(ledger(user)).isEqualTo(100);

        // A captured signed request replayed byte for byte inside the timestamp window takes points back once.
        String body = "{\"event\":\"refund\",\"orderId\":\"order-r9\",\"amount\":1000,\"currency\":\"ARS\",\"refundId\":\"rf-1\"}";
        String ts = String.valueOf(Instant.now().getEpochSecond());
        for (int i = 0; i < 5; i++) {
            assertThat(post(integration.secret(), integration.keyId(), ts, body).getStatusCode()).isEqualTo(HttpStatus.OK);
        }
        assertThat(ledger(user)).isEqualTo(90);
    }

    @Test
    void anotherIntegrationCannotRefundThisOnesOrder() {
        String name = uniqueName("shopper");
        User user = createUser(name);
        postValid("order-r10", name, "10000");
        IntegrationResponse other = restTemplate.exchange(
            baseUrl() + "/integrations", HttpMethod.POST,
            authed(adminToken, new IntegrationCreateRequest("Otra tienda", onlineStorefront.getId(), new BigDecimal("0.01"), "ARS")),
            IntegrationResponse.class
        ).getBody();

        String body = "{\"event\":\"refund\",\"orderId\":\"order-r10\"}";
        ResponseEntity<String> response = post(other.secret(), other.keyId(), String.valueOf(Instant.now().getEpochSecond()), body);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(ledger(user)).isEqualTo(100);
    }

    @Test
    void refundForAnOrderWeNeverSawIsA404SoTheSenderCanRetry() {
        ResponseEntity<String> response = postRefund("order-never-seen", null, null);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(response.getBody()).isEqualTo(json("UNKNOWN_ORDER", 0));
    }

    @Test
    void refundingAPurchaseThatEarnedNothingAnswersRefundedWithZero() {
        String name = uniqueName("shopper");
        User user = createUser(name);
        postValid("order-r5", name, "50");

        assertThat(postRefund("order-r5", null, null).getBody()).isEqualTo(json("REFUNDED", 0));
        assertThat(ledger(user)).isZero();
    }

    @Test
    void refundAfterThePointsWereSpentLeavesTheBalanceNegative() {
        String name = uniqueName("shopper");
        User user = createUser(name);
        postValid("order-r6", name, "10000");
        Reward reward = createReward("Premio " + UUID.randomUUID(), 100);
        ResponseEntity<String> claim = restTemplate.exchange(
            baseUrl() + "/users/claim-reward", HttpMethod.POST,
            authed(loginUser(name), new ClaimRewardRequest(user.getId(), reward.getId())), String.class
        );
        assertThat(claim.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(ledger(user)).isZero();

        assertThat(postRefund("order-r6", null, null).getBody()).isEqualTo(json("REFUNDED", 100));

        assertThat(ledger(user)).isEqualTo(-100);
    }

    @Test
    void pointsThatAlreadyExpiredAreNotTakenBackASecondTime() {
        String name = uniqueName("shopper");
        User user = createUser(name);
        postValid("order-r7", name, "10000");
        jdbc.update(
            "update point_transactions set expires_at = now() - interval '1 minute' where user_id = ? and transaction_type = 'earn'", user.getId()
        );
        expirationWorker.processPair(user.getId(), defaultProgram().getId());
        assertThat(ledger(user)).isZero();

        assertThat(postRefund("order-r7", null, null).getBody()).isEqualTo(json("REFUNDED", 0));

        assertThat(ledger(user)).isZero();
    }

    @Test
    void refundRejectsAnUnknownEventAMismatchedCurrencyAndABadSignature() {
        String name = uniqueName("shopper");
        createUser(name);
        postValid("order-r8", name, "10000");
        String now = String.valueOf(Instant.now().getEpochSecond());

        assertThat(post(integration.secret(), integration.keyId(), now, "{\"event\":\"chargeback\",\"orderId\":\"order-r8\"}").getStatusCode())
            .isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(post(integration.secret(), integration.keyId(), now, "{\"event\":\"refund\",\"orderId\":\"order-r8\",\"amount\":10,\"currency\":\"USD\",\"refundId\":\"x\"}").getStatusCode())
            .isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(post("wrong-secret", integration.keyId(), now, "{\"event\":\"refund\",\"orderId\":\"order-r8\"}").getStatusCode())
            .isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(totalPoints(name)).isEqualTo(100);
    }
}
