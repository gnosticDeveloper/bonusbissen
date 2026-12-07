package studio.gnosticdeveloper.bonusbissen.merchant;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.UUID;
import java.util.concurrent.atomic.AtomicLong;
import org.junit.jupiter.api.Test;

class IntegrationRateLimiterTest {

    private static final long SECOND = 1_000_000_000L;

    private final AtomicLong now = new AtomicLong(0);
    private final IntegrationRateLimiter limiter = new IntegrationRateLimiter(now::get);
    private final UUID integration = UUID.randomUUID();

    @Test
    void allowsUpToTheLimitInOneBurstThenTellsWhenToRetry() {
        assertThat(limiter.tryAcquire(integration, 60, 60)).isZero();

        // 60/min refills one order per second.
        assertThat(limiter.tryAcquire(integration, 60, 1)).isEqualTo(1);
        assertThat(limiter.tryAcquire(integration, 60, 10)).isEqualTo(10);
    }

    @Test
    void refillsOverTimeButNeverBeyondCapacity() {
        limiter.tryAcquire(integration, 60, 60);
        now.addAndGet(5 * SECOND);
        assertThat(limiter.tryAcquire(integration, 60, 5)).isZero();
        assertThat(limiter.tryAcquire(integration, 60, 1)).isEqualTo(1);

        now.addAndGet(3600 * SECOND);
        assertThat(limiter.tryAcquire(integration, 60, 60)).isZero();
        assertThat(limiter.tryAcquire(integration, 60, 1)).isEqualTo(1);
    }

    @Test
    void aRefusedRequestTakesNothing() {
        limiter.tryAcquire(integration, 60, 50);
        assertThat(limiter.tryAcquire(integration, 60, 20)).isPositive();
        assertThat(limiter.tryAcquire(integration, 60, 10)).isZero();
    }

    @Test
    void integrationsDoNotShareABucket() {
        limiter.tryAcquire(integration, 60, 60);
        assertThat(limiter.tryAcquire(UUID.randomUUID(), 60, 60)).isZero();
    }

    @Test
    void aCostAboveCapacityIsLoweredSoItCanStillPassWhenFull() {
        assertThat(limiter.tryAcquire(integration, 10, 300)).isZero();
        assertThat(limiter.tryAcquire(integration, 10, 300)).isPositive();
    }
}
