package studio.gnosticdeveloper.bonusbissen.service;

import java.time.Clock;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import studio.gnosticdeveloper.bonusbissen.entity.Holiday;
import studio.gnosticdeveloper.bonusbissen.entity.HolidayType;
import studio.gnosticdeveloper.bonusbissen.repository.HolidayRepository;

/**
 * Keeps the holidays table in step with the public API: this year and next, monthly and once at
 * startup. The calendar can change after it is published (a tourist bridge decree, a moved holiday),
 * so each run upserts what the API lists and removes upcoming dates it no longer lists. A year the API
 * cannot deliver, or returns empty, is left untouched; the last good data stays.
 */
@Service
public class HolidaySyncService {

    private static final Logger log = LoggerFactory.getLogger(HolidaySyncService.class);

    private final HolidayClient holidayClient;
    private final HolidayRepository holidayRepository;
    private final TransactionTemplate transactionTemplate;
    private final Clock clock;
    private final boolean enabled;

    public HolidaySyncService(
        HolidayClient holidayClient,
        HolidayRepository holidayRepository,
        TransactionTemplate transactionTemplate,
        Clock clock,
        @Value("${app.holidays.enabled:true}") boolean enabled
    ) {
        this.holidayClient = holidayClient;
        this.holidayRepository = holidayRepository;
        this.transactionTemplate = transactionTemplate;
        this.clock = clock;
        this.enabled = enabled;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void syncAtStartup() {
        runSafely();
    }

    // The cron is read in Argentine time too, not the server's zone.
    @Scheduled(cron = "${app.holidays.sync-cron}", zone = "America/Argentina/Buenos_Aires")
    public void runScheduledSync() {
        runSafely();
    }

    // A @Scheduled method that throws gets deregistered, so nothing escapes this wrapper.
    private void runSafely() {
        if (!enabled) {
            return;
        }
        try {
            int synced = sync(LocalDate.now(clock));
            log.info("Synced {} holiday(s)", synced);
        } catch (Exception e) {
            log.error("Holiday sync failed", e);
        }
    }

    /** Syncs the year of {@code today} and the next one; returns how many holidays were written. */
    public int sync(LocalDate today) {
        int written = 0;
        for (int year = today.getYear(); year <= today.getYear() + 1; year++) {
            try {
                written += syncYear(year, today);
            } catch (Exception e) {
                log.warn("Holiday sync for {} failed; keeping the last good data", year, e);
            }
        }
        return written;
    }

    private int syncYear(int year, LocalDate today) {
        // The HTTP call stays outside the transaction so a slow API never holds a connection.
        List<HolidayClient.RemoteHoliday> remote = holidayClient.fetchYear(year);
        if (remote.isEmpty()) {
            log.warn("Holiday API returned nothing for {}; keeping the last good data", year);
            return 0;
        }
        return transactionTemplate.execute(status -> store(year, today, remote));
    }

    private int store(int year, LocalDate today, List<HolidayClient.RemoteHoliday> remote) {
        OffsetDateTime syncStart = OffsetDateTime.now();
        int written = 0;
        for (HolidayClient.RemoteHoliday item : remote) {
            HolidayType type = toType(item.type());
            if (item.date() == null || item.name() == null || type == null) {
                log.warn("Skipping unrecognised holiday entry {}", item);
                continue;
            }
            holidayRepository.save(new Holiday(item.date(), item.name(), type, syncStart));
            written++;
        }
        LocalDate from = today.isAfter(LocalDate.of(year, 1, 1)) ? today : LocalDate.of(year, 1, 1);
        holidayRepository.deleteStale(from, LocalDate.of(year, 12, 31), syncStart);
        return written;
    }

    private static HolidayType toType(String remoteType) {
        if (remoteType == null) {
            return null;
        }
        return switch (remoteType) {
            case "inamovible" -> HolidayType.FIXED;
            case "trasladable" -> HolidayType.MOVABLE;
            case "puente" -> HolidayType.BRIDGE;
            default -> null;
        };
    }
}
