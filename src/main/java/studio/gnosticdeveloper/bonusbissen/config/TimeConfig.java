package studio.gnosticdeveloper.bonusbissen.config;

import java.time.Clock;
import java.time.ZoneId;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Business dates (today's holiday, a storefront's hours, "open now") are Argentine dates, whatever
 * time zone the server or container runs in. A plain {@code LocalDate.now()} would use the JVM's
 * zone, which in a container is usually UTC: from 21:00 to midnight in Argentina it is already the
 * next day there.
 */
@Configuration
public class TimeConfig {

    public static final ZoneId BUSINESS_ZONE = ZoneId.of("America/Argentina/Buenos_Aires");

    @Bean
    public Clock businessClock() {
        return Clock.system(BUSINESS_ZONE);
    }
}
