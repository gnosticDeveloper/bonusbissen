package studio.gnosticdeveloper.bonusbissen.mercadopago;

import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatusCode;
import org.springframework.stereotype.Component;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;

/** Calls MP's {@code /oauth/token}: trades an authorization code for tokens, and refreshes them. */
@Component
public class MercadoPagoOAuthClient {

    private static final Logger log = LoggerFactory.getLogger(MercadoPagoOAuthClient.class);

    private final RestClient restClient;
    private final String clientId;
    private final String clientSecret;
    private final String redirectUri;

    public MercadoPagoOAuthClient(
        @Value("${app.mercadopago.base-url}") String baseUrl,
        @Value("${app.mercadopago.oauth.client-id}") String clientId,
        @Value("${app.mercadopago.oauth.client-secret}") String clientSecret,
        @Value("${app.mercadopago.oauth.redirect-uri}") String redirectUri
    ) {
        this.restClient = RestClient.builder().baseUrl(baseUrl).requestFactory(MercadoPagoSellerClient.withTimeouts()).build();
        this.clientId = clientId;
        this.clientSecret = clientSecret;
        this.redirectUri = redirectUri;
    }

    public OAuthTokens exchangeCode(String code) {
        log.info("Exchanging Mercado Pago OAuth authorization code");
        return token(Map.of(
            "client_id", clientId,
            "client_secret", clientSecret,
            "grant_type", "authorization_code",
            "code", code,
            "redirect_uri", redirectUri
        ));
    }

    public OAuthTokens refresh(String refreshToken) {
        log.info("Refreshing Mercado Pago OAuth token");
        return token(Map.of(
            "client_id", clientId,
            "client_secret", clientSecret,
            "grant_type", "refresh_token",
            "refresh_token", refreshToken
        ));
    }

    @SuppressWarnings("unchecked")
    private OAuthTokens token(Map<String, String> body) {
        if ("unset".equals(clientId) || "unset".equals(clientSecret)) {
            throw new IllegalStateException("app.mercadopago.oauth client credentials are not configured");
        }
        Map<String, Object> response;
        try {
            response = restClient
                .post()
                .uri("/oauth/token")
                .body(body)
                .retrieve()
                .onStatus(HttpStatusCode::isError, (req, res) -> {
                    String responseBody = new String(res.getBody().readAllBytes());
                    throw new MercadoPagoApiException("Mercado Pago OAuth token request failed with status " + res.getStatusCode() + ": " + responseBody, res.getStatusCode().value());
                })
                .body(Map.class);
        } catch (ResourceAccessException e) {
            throw new MercadoPagoApiException("Mercado Pago OAuth token request could not be completed: " + e.getMessage());
        }
        if (response == null || response.get("access_token") == null || response.get("refresh_token") == null) {
            throw new MercadoPagoApiException("Mercado Pago OAuth response had no access or refresh token");
        }
        Object expiresIn = response.get("expires_in");
        long seconds = expiresIn instanceof Number n ? n.longValue() : 15_552_000L;
        return new OAuthTokens(
            response.get("access_token").toString(),
            response.get("refresh_token").toString(),
            seconds,
            String.valueOf(response.get("user_id"))
        );
    }
}
