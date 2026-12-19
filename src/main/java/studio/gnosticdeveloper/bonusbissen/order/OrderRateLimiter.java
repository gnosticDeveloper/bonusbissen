package studio.gnosticdeveloper.bonusbissen.order;

import java.time.Clock;
import java.time.Duration;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;
import studio.gnosticdeveloper.bonusbissen.exception.TooManyRequestsException;

/**
 * Fixed one-minute windows in Redis, so the limit holds across application instances. The order
 * endpoint is public, so it is bounded per storefront and, for signed-in customers, per user.
 */
@Component
public class OrderRateLimiter {

    private static final Duration WINDOW = Duration.ofMinutes(1);

    private final StringRedisTemplate redis;
    private final Clock clock;
    private final int perStorefront;
    private final int perUser;

    public OrderRateLimiter(
        StringRedisTemplate redis,
        Clock clock,
        @Value("${app.mercadopago.orders.rate-limit-per-minute}") int perStorefront,
        @Value("${app.mercadopago.orders.user-rate-limit-per-minute}") int perUser
    ) {
        this.redis = redis;
        this.clock = clock;
        this.perStorefront = perStorefront;
        this.perUser = perUser;
    }

    public void check(UUID storefrontId, UUID userId) {
        take("storefront:" + storefrontId, perStorefront);
        if (userId != null) {
            take("user:" + userId, perUser);
        }
    }

    private void take(String bucket, int limit) {
        long window = clock.millis() / WINDOW.toMillis();
        String key = "order-rate:" + bucket + ":" + window;
        Long count = redis.opsForValue().increment(key);
        if (count != null && count == 1) {
            redis.expire(key, WINDOW.multipliedBy(2));
        }
        if (count != null && count > limit) {
            long retryAfter = Math.max(1, (WINDOW.toMillis() - clock.millis() % WINDOW.toMillis() + 999) / 1000);
            throw new TooManyRequestsException(
                "Order rate limit exceeded for " + bucket,
                "Hay demasiados pedidos en este momento. Probá de nuevo en unos segundos.",
                retryAfter
            );
        }
    }
}
