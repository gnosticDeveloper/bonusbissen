package studio.gnosticdeveloper.bonusbissen.mercadopago;

import java.time.Duration;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;

/** Mercado Pago calls made with a merchant's own access token (their account, their money). */
@Component
public class MercadoPagoSellerClient {

    private static final Logger log = LoggerFactory.getLogger(MercadoPagoSellerClient.class);

    private final RestClient restClient;

    public MercadoPagoSellerClient(@Value("${app.mercadopago.base-url}") String baseUrl) {
        this.restClient = RestClient.builder().baseUrl(baseUrl).requestFactory(withTimeouts()).build();
    }

    /**
     * POST /v1/orders (Checkout Pro through the Orders API) -- callers read "id" and "checkout_url".
     * The idempotency key makes a repeated call return the same order instead of creating another.
     */
    public Map<String, Object> createOrder(String accessToken, String idempotencyKey, Map<String, Object> order) {
        log.info("Creating Mercado Pago order (externalReference={})", order.get("external_reference"));
        return exchange(HttpMethod.POST, "/v1/orders", accessToken, idempotencyKey, order);
    }

    /** GET /v1/orders/{id} */
    public Map<String, Object> getOrder(String accessToken, String orderId) {
        log.info("Fetching Mercado Pago order {}", orderId);
        return exchange(HttpMethod.GET, "/v1/orders/" + orderId, accessToken, null, null);
    }

    /** GET /v1/payments/{id}, for notifications that still arrive on the legacy payment topic. */
    public Map<String, Object> getPayment(String accessToken, String paymentId) {
        log.info("Fetching Mercado Pago payment {}", paymentId);
        return exchange(HttpMethod.GET, "/v1/payments/" + paymentId, accessToken, null, null);
    }

    /** Mercado Pago must never be able to hold a request thread (or a database lock) open indefinitely. */
    static SimpleClientHttpRequestFactory withTimeouts() {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(5));
        factory.setReadTimeout(Duration.ofSeconds(15));
        return factory;
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> exchange(HttpMethod method, String path, String accessToken, String idempotencyKey, Map<String, Object> body) {
        RestClient.RequestBodySpec request = restClient.method(method).uri(path).header("Authorization", "Bearer " + accessToken);
        if (idempotencyKey != null) {
            request = request.header("X-Idempotency-Key", idempotencyKey);
        }
        if (body != null) {
            request = request.body(body);
        }
        Map<String, Object> response;
        try {
            response = request
                .retrieve()
                .onStatus(HttpStatusCode::isError, (req, res) -> {
                    String responseBody = new String(res.getBody().readAllBytes());
                    throw new MercadoPagoApiException("Mercado Pago request to " + path + " failed with status " + res.getStatusCode() + ": " + responseBody, res.getStatusCode().value());
                })
                .body(Map.class);
        } catch (ResourceAccessException e) {
            throw new MercadoPagoApiException("Mercado Pago request to " + path + " could not be completed: " + e.getMessage());
        }
        if (response == null) {
            throw new MercadoPagoApiException("Mercado Pago request to " + path + " returned an empty body");
        }
        return response;
    }
}
