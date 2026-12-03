package studio.gnosticdeveloper.bonusbissen.merchant;

import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.LongSupplier;
import org.springframework.stereotype.Component;

/**
 * Token bucket per integration, in memory: a bucket holds up to one minute's worth of orders and
 * refills continuously, so a steady rate and a short burst both fit. Each application instance
 * counts on its own, which is the intended shape for scaling out (the limit is per instance, so the
 * cluster-wide ceiling grows with the instances). A request that doesn't fit takes nothing.
 */
@Component
public class IntegrationRateLimiter {

    private static final long NANOS_PER_SECOND = 1_000_000_000L;
    private static final long SECONDS_PER_MINUTE = 60;

    private static final class Bucket {
        double tokens;
        long lastNanos;

        Bucket(double tokens, long lastNanos) {
            this.tokens = tokens;
            this.lastNanos = lastNanos;
        }
    }

    private final Map<UUID, Bucket> buckets = new ConcurrentHashMap<>();
    private final LongSupplier nanoClock;

    public IntegrationRateLimiter() {
        this(System::nanoTime);
    }

    IntegrationRateLimiter(LongSupplier nanoClock) {
        this.nanoClock = nanoClock;
    }

    /**
     * Takes {@code cost} orders from the integration's bucket. A cost above what the bucket can ever
     * hold is lowered to its capacity, so a limit set below the batch size never blocks a batch for good.
     *
     * @return 0 if allowed, otherwise the whole seconds the caller should wait before retrying (at least 1)
     */
    public long tryAcquire(UUID integrationId, int perMinute, int cost) {
        double capacity = perMinute;
        double ratePerSecond = perMinute / (double) SECONDS_PER_MINUTE;
        double needed = Math.min(Math.max(cost, 1), capacity);
        long now = nanoClock.getAsLong();
        Bucket bucket = buckets.computeIfAbsent(integrationId, id -> new Bucket(capacity, now));
        synchronized (bucket) {
            double elapsedSeconds = Math.max(0, now - bucket.lastNanos) / (double) NANOS_PER_SECOND;
            bucket.tokens = Math.min(capacity, bucket.tokens + elapsedSeconds * ratePerSecond);
            bucket.lastNanos = now;
            if (bucket.tokens >= needed) {
                bucket.tokens -= needed;
                return 0;
            }
            return Math.max(1, (long) Math.ceil((needed - bucket.tokens) / ratePerSecond));
        }
    }
}
