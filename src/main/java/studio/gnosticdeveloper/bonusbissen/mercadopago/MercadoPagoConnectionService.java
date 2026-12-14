package studio.gnosticdeveloper.bonusbissen.mercadopago;

import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.Base64;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.util.UriComponentsBuilder;
import studio.gnosticdeveloper.bonusbissen.exception.BadRequestException;
import studio.gnosticdeveloper.bonusbissen.exception.ConflictException;
import studio.gnosticdeveloper.bonusbissen.merchant.MerchantSecretCipher;

/**
 * Links an organization's own Mercado Pago account through OAuth. The browser round-trip is
 * authenticated by a random one-time {@code state} kept in Redis for a few minutes, which maps back
 * to the organization that asked for it.
 */
@Service
public class MercadoPagoConnectionService {

    private static final Logger log = LoggerFactory.getLogger(MercadoPagoConnectionService.class);

    private static final String STATE_PREFIX = "mp-oauth-state:";
    /** Tokens last 180 days; refresh well before, so an order never meets an expired one. */
    private static final Duration REFRESH_MARGIN = Duration.ofDays(7);
    private static final SecureRandom RANDOM = new SecureRandom();

    private final MercadoPagoConnectionRepository repository;
    private final MercadoPagoOAuthClient oauthClient;
    private final MerchantSecretCipher cipher;
    private final StringRedisTemplate redis;
    private final TransactionTemplate transactions;
    private final Clock clock;
    private final String clientId;
    private final String authUrl;
    private final String redirectUri;
    private final Duration stateTtl;

    public MercadoPagoConnectionService(
        MercadoPagoConnectionRepository repository,
        MercadoPagoOAuthClient oauthClient,
        MerchantSecretCipher cipher,
        StringRedisTemplate redis,
        TransactionTemplate transactions,
        Clock clock,
        @Value("${app.mercadopago.oauth.client-id}") String clientId,
        @Value("${app.mercadopago.oauth.auth-url}") String authUrl,
        @Value("${app.mercadopago.oauth.redirect-uri}") String redirectUri,
        @Value("${app.mercadopago.oauth.state-ttl-minutes}") long stateTtlMinutes
    ) {
        this.repository = repository;
        this.oauthClient = oauthClient;
        this.cipher = cipher;
        this.redis = redis;
        this.transactions = transactions;
        this.clock = clock;
        this.clientId = clientId;
        this.authUrl = authUrl;
        this.redirectUri = redirectUri;
        this.stateTtl = Duration.ofMinutes(stateTtlMinutes);
    }

    public MercadoPagoConnectionStatus status(UUID organizationId) {
        return repository
            .findById(organizationId)
            .map(c -> new MercadoPagoConnectionStatus(!c.isNeedsReconnect(), c.isNeedsReconnect(), c.getConnectedAt()))
            .orElseGet(MercadoPagoConnectionStatus::none);
    }

    /** The MP page the merchant must visit to approve access. */
    public String authorizeUrl(UUID organizationId) {
        if ("unset".equals(clientId)) {
            throw new ConflictException(
                "app.mercadopago.oauth.client-id is not configured",
                "La conexión con Mercado Pago no está disponible por el momento."
            );
        }
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        String state = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        redis.opsForValue().set(STATE_PREFIX + state, organizationId.toString(), stateTtl);
        return UriComponentsBuilder.fromUriString(authUrl)
            .queryParam("client_id", clientId)
            .queryParam("response_type", "code")
            .queryParam("platform_id", "mp")
            .queryParam("state", state)
            .queryParam("redirect_uri", redirectUri)
            .build()
            .encode()
            .toUriString();
    }

    /** Finishes the round-trip. The state is consumed whether or not the exchange succeeds. */
    public void complete(String code, String state) {
        String orgId = state == null ? null : redis.opsForValue().getAndDelete(STATE_PREFIX + state);
        if (orgId == null || code == null || code.isBlank()) {
            throw new BadRequestException("Invalid or expired Mercado Pago OAuth state", "El enlace expiró. Intentá conectar Mercado Pago de nuevo.");
        }
        UUID organizationId = UUID.fromString(orgId);
        OAuthTokens tokens = oauthClient.exchangeCode(code);
        OffsetDateTime now = OffsetDateTime.now(clock);
        transactions.executeWithoutResult(status -> {
            MercadoPagoConnection connection = repository.findForUpdate(organizationId).orElseGet(MercadoPagoConnection::new);
            connection.setOrganizationId(organizationId);
            connection.setMpUserId(tokens.userId());
            store(connection, tokens, now);
            connection.setNeedsReconnect(false);
            connection.setConnectedAt(now);
            repository.save(connection);
        });
        log.info("Organization {} connected Mercado Pago account {}", organizationId, tokens.userId());
    }

    public void disconnect(UUID organizationId) {
        repository.deleteById(organizationId);
    }

    /**
     * A usable access token for the organization, refreshed first when close to expiry.
     *
     * @throws ConflictException when the organization has not connected, or must reconnect
     */
    public String accessTokenFor(UUID organizationId) {
        MercadoPagoConnection connection = repository.findById(organizationId).orElseThrow(MercadoPagoConnectionService::notConnected);
        if (connection.isNeedsReconnect()) {
            throw notConnected();
        }
        if (connection.getExpiresAt().isAfter(OffsetDateTime.now(clock).plus(REFRESH_MARGIN))) {
            return cipher.decrypt(connection.getAccessToken());
        }
        return refresh(organizationId);
    }

    private String refresh(UUID organizationId) {
        String token = transactions.execute(status -> {
            MercadoPagoConnection connection = repository.findForUpdate(organizationId).orElseThrow(MercadoPagoConnectionService::notConnected);
            OffsetDateTime now = OffsetDateTime.now(clock);
            if (connection.isNeedsReconnect()) {
                return null;
            }
            // Another request may have refreshed while this one waited for the row.
            if (connection.getExpiresAt().isAfter(now.plus(REFRESH_MARGIN))) {
                return cipher.decrypt(connection.getAccessToken());
            }
            try {
                OAuthTokens tokens = oauthClient.refresh(cipher.decrypt(connection.getRefreshToken()));
                store(connection, tokens, now);
                repository.save(connection);
                return tokens.accessToken();
            } catch (MercadoPagoApiException e) {
                if (e.isRejected()) {
                    log.warn("Mercado Pago refused the refresh token of organization {}; it must reconnect", organizationId);
                    connection.setNeedsReconnect(true);
                    repository.save(connection);
                    return null;
                }
                throw e;
            }
        });
        if (token == null) {
            throw notConnected();
        }
        return token;
    }

    private void store(MercadoPagoConnection connection, OAuthTokens tokens, OffsetDateTime now) {
        connection.setAccessToken(cipher.encrypt(tokens.accessToken()));
        connection.setRefreshToken(cipher.encrypt(tokens.refreshToken()));
        connection.setExpiresAt(now.plusSeconds(tokens.expiresInSeconds()));
    }

    private static ConflictException notConnected() {
        return new ConflictException(
            "Organization has no usable Mercado Pago connection",
            "Este negocio todavía no puede recibir pedidos online."
        );
    }
}
