package studio.gnosticdeveloper.bonusbissen.service;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import studio.gnosticdeveloper.bonusbissen.dto.response.OpenStatusResponse;
import studio.gnosticdeveloper.bonusbissen.dto.response.OpenStatusResponse.DayKind;
import studio.gnosticdeveloper.bonusbissen.dto.response.OpenStatusResponse.State;
import studio.gnosticdeveloper.bonusbissen.dto.response.TimeRangeResponse;
import studio.gnosticdeveloper.bonusbissen.entity.Holiday;
import studio.gnosticdeveloper.bonusbissen.entity.OpeningPeriod;
import studio.gnosticdeveloper.bonusbissen.entity.Storefront;
import studio.gnosticdeveloper.bonusbissen.entity.StorefrontHourException;
import studio.gnosticdeveloper.bonusbissen.repository.HolidayRepository;
import studio.gnosticdeveloper.bonusbissen.repository.StorefrontHourExceptionRepository;

/**
 * "Open now" for customer-facing storefront cards. A storefront override wins, otherwise a holiday
 * means closed, otherwise the weekly hours. Works on a whole page of storefronts with two queries.
 */
@Service
public class OpenStatusService {

    /** How far ahead to look for the next opening (and for the end of the current one). */
    private static final int LOOKAHEAD_DAYS = 7;

    private final HolidayRepository holidayRepository;
    private final StorefrontHourExceptionRepository exceptionRepository;
    private final Clock clock;

    public OpenStatusService(HolidayRepository holidayRepository, StorefrontHourExceptionRepository exceptionRepository, Clock clock) {
        this.holidayRepository = holidayRepository;
        this.exceptionRepository = exceptionRepository;
        this.clock = clock;
    }

    /** The status of each storefront, keyed by id. */
    @Transactional(readOnly = true)
    public Map<UUID, OpenStatusResponse> statusOf(Collection<Storefront> storefronts) {
        Map<UUID, OpenStatusResponse> result = new HashMap<>();
        List<Storefront> scheduled = new ArrayList<>();
        for (Storefront storefront : storefronts) {
            if (storefront.isOnline() || storefront.getHours().isEmpty()) {
                result.put(storefront.getId(), OpenStatusResponse.UNKNOWN);
            } else {
                scheduled.add(storefront);
            }
        }
        if (scheduled.isEmpty()) {
            return result;
        }

        LocalDateTime now = LocalDateTime.now(clock);
        LocalDate today = now.toLocalDate();
        // Yesterday too: an interval that started yesterday may run past midnight into today.
        LocalDate from = today.minusDays(1);
        LocalDate to = today.plusDays(LOOKAHEAD_DAYS);

        Map<LocalDate, String> holidays = holidayRepository.findByDateBetweenOrderByDate(from, to).stream()
            .collect(Collectors.toMap(Holiday::getDate, Holiday::getName, (a, b) -> b));
        Map<UUID, Map<LocalDate, StorefrontHourException>> overrides = new HashMap<>();
        List<UUID> ids = scheduled.stream().map(Storefront::getId).toList();
        for (StorefrontHourException exception : exceptionRepository.findByStorefrontIdInAndDateBetween(ids, from, to)) {
            overrides.computeIfAbsent(exception.getStorefront().getId(), id -> new HashMap<>()).put(exception.getDate(), exception);
        }

        for (Storefront storefront : scheduled) {
            Map<LocalDate, StorefrontHourException> own = overrides.getOrDefault(storefront.getId(), Map.of());
            result.put(storefront.getId(), status(storefront.getHours(), own, holidays, now, from, to));
        }
        return result;
    }

    private OpenStatusResponse status(
        List<OpeningPeriod> weekly,
        Map<LocalDate, StorefrontHourException> overrides,
        Map<LocalDate, String> holidays,
        LocalDateTime now,
        LocalDate from,
        LocalDate to
    ) {
        List<Interval> intervals = new ArrayList<>();
        for (LocalDate date = from; !date.isAfter(to); date = date.plusDays(1)) {
            for (LocalTime[] range : rangesOn(date, weekly, overrides.get(date), holidays.containsKey(date))) {
                LocalDateTime start = date.atTime(range[0]);
                // Closing at or before the opening time runs past midnight; equal times mean 24 hours.
                LocalDateTime end = range[1].isAfter(range[0]) ? date.atTime(range[1]) : date.plusDays(1).atTime(range[1]);
                intervals.add(new Interval(start, end));
            }
        }
        List<Interval> merged = merge(intervals);
        OpenStatusResponse.Today today = today(now.toLocalDate(), weekly, overrides, holidays);

        for (Interval interval : merged) {
            if (!interval.start.isAfter(now) && interval.end.isAfter(now)) {
                // Only intervals starting up to the end of day `to` are loaded, so an opening that runs to
                // the end of that day may continue into one that was not: its closing time is unknown.
                OffsetDateTime closesAt = interval.end.isBefore(to.plusDays(1).atStartOfDay()) ? offset(interval.end) : null;
                return new OpenStatusResponse(State.OPEN, closesAt, null, today);
            }
        }
        OffsetDateTime nextOpensAt = merged.stream()
            .filter(interval -> interval.start.isAfter(now))
            .findFirst()
            .map(interval -> offset(interval.start))
            .orElse(null);
        return new OpenStatusResponse(State.CLOSED, null, nextOpensAt, today);
    }

    /** The intervals starting on {@code date}. */
    private static List<LocalTime[]> rangesOn(LocalDate date, List<OpeningPeriod> weekly, StorefrontHourException override, boolean holiday) {
        if (override != null) {
            if (override.isClosed()) {
                return List.of();
            }
            if (!override.getPeriods().isEmpty()) {
                return override.getPeriods().stream()
                    .map(p -> new LocalTime[] { p.getOpensAt(), p.getClosesAt() })
                    .sorted(Comparator.comparing(range -> range[0]))
                    .toList();
            }
        } else if (holiday) {
            return List.of();
        }
        int dayOfWeek = date.getDayOfWeek().getValue();
        return weekly.stream()
            .filter(p -> p.getDayOfWeek() == dayOfWeek)
            .map(p -> new LocalTime[] { p.getOpensAt(), p.getClosesAt() })
            .sorted(Comparator.comparing(range -> range[0]))
            .toList();
    }

    private static OpenStatusResponse.Today today(LocalDate date, List<OpeningPeriod> weekly, Map<LocalDate, StorefrontHourException> overrides, Map<LocalDate, String> holidays) {
        StorefrontHourException override = overrides.get(date);
        String holidayName = holidays.get(date);
        DayKind kind;
        if (override != null && override.isClosed()) {
            kind = DayKind.CLOSED;
        } else if (override != null && !override.getPeriods().isEmpty()) {
            kind = DayKind.SPECIAL;
        } else if (holidayName != null) {
            kind = override != null ? DayKind.HOLIDAY_OPEN : DayKind.HOLIDAY_CLOSED;
        } else {
            kind = DayKind.REGULAR;
        }
        List<TimeRangeResponse> hours = rangesOn(date, weekly, override, holidayName != null).stream()
            .map(range -> new TimeRangeResponse(range[0], range[1]))
            .toList();
        return new OpenStatusResponse.Today(date, kind, holidayName, hours);
    }

    /** Joins intervals that touch or overlap, so "closes at" is when the storefront really closes. */
    private static List<Interval> merge(List<Interval> intervals) {
        List<Interval> sorted = new ArrayList<>(intervals);
        sorted.sort(Comparator.comparing(Interval::start));
        List<Interval> merged = new ArrayList<>();
        for (Interval interval : sorted) {
            Interval last = merged.isEmpty() ? null : merged.getLast();
            if (last != null && !interval.start.isAfter(last.end)) {
                merged.set(merged.size() - 1, new Interval(last.start, interval.end.isAfter(last.end) ? interval.end : last.end));
            } else {
                merged.add(interval);
            }
        }
        return merged;
    }

    private OffsetDateTime offset(LocalDateTime time) {
        return time.atZone(clock.getZone()).toOffsetDateTime();
    }

    private record Interval(LocalDateTime start, LocalDateTime end) {}
}
