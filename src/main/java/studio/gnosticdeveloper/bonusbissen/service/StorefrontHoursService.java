package studio.gnosticdeveloper.bonusbissen.service;

import java.time.Clock;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import studio.gnosticdeveloper.bonusbissen.dto.request.HourExceptionRequest;
import studio.gnosticdeveloper.bonusbissen.dto.request.TimeRangeRequest;
import studio.gnosticdeveloper.bonusbissen.entity.ExceptionPeriod;
import studio.gnosticdeveloper.bonusbissen.entity.OpeningPeriod;
import studio.gnosticdeveloper.bonusbissen.entity.Storefront;
import studio.gnosticdeveloper.bonusbissen.entity.StorefrontHourException;
import studio.gnosticdeveloper.bonusbissen.exception.BadRequestException;
import studio.gnosticdeveloper.bonusbissen.exception.NotFoundException;
import studio.gnosticdeveloper.bonusbissen.repository.HolidayRepository;
import studio.gnosticdeveloper.bonusbissen.repository.StorefrontHourExceptionRepository;
import studio.gnosticdeveloper.bonusbissen.repository.StorefrontRepository;

/**
 * Per-date overrides of a storefront's weekly hours, and the rule that combines weekly hours,
 * holidays and overrides into what a storefront does on a given date.
 */
@Service
public class StorefrontHoursService {

    private static final int MINUTES_PER_DAY = 24 * 60;
    private static final int MAX_DAYS_AHEAD = 2 * 366;

    private final StorefrontRepository storefrontRepository;
    private final StorefrontHourExceptionRepository exceptionRepository;
    private final HolidayRepository holidayRepository;
    private final Clock clock;

    public StorefrontHoursService(
        StorefrontRepository storefrontRepository,
        StorefrontHourExceptionRepository exceptionRepository,
        HolidayRepository holidayRepository,
        Clock clock
    ) {
        this.storefrontRepository = storefrontRepository;
        this.exceptionRepository = exceptionRepository;
        this.holidayRepository = holidayRepository;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public List<StorefrontHourException> listUpcoming(UUID storefrontId, UUID organizationId) {
        getOwned(storefrontId, organizationId);
        return exceptionRepository.findByStorefrontIdAndDateGreaterThanEqualOrderByDate(storefrontId, LocalDate.now(clock));
    }

    @Transactional
    public StorefrontHourException put(UUID storefrontId, LocalDate date, HourExceptionRequest request, UUID organizationId) {
        Storefront storefront = getOwned(storefrontId, organizationId);
        LocalDate today = LocalDate.now(clock);
        if (date.isBefore(today) || date.isAfter(today.plusDays(MAX_DAYS_AHEAD))) {
            throw new BadRequestException("Exception date out of range: " + date + ".", "La fecha debe ser de hoy en adelante y dentro de los próximos dos años.");
        }
        List<TimeRangeRequest> hours = request.hours() == null ? List.of() : request.hours();
        if (request.closed() && !hours.isEmpty()) {
            throw new BadRequestException("A closed day cannot have hours.", "Un día cerrado no puede tener horarios.");
        }
        checkNoOverlap(hours);

        StorefrontHourException exception = exceptionRepository.findByStorefrontIdAndDate(storefrontId, date).orElseGet(() -> {
            StorefrontHourException created = new StorefrontHourException();
            created.setStorefront(storefront);
            created.setDate(date);
            return created;
        });
        exception.setClosed(request.closed());
        exception.getPeriods().clear();
        for (TimeRangeRequest range : hours) {
            exception.getPeriods().add(new ExceptionPeriod(range.opensAt(), range.closesAt()));
        }
        return exceptionRepository.save(exception);
    }

    /** Removes the override, so the date goes back to the default (closed on a holiday, weekly hours otherwise). */
    @Transactional
    public void delete(UUID storefrontId, LocalDate date, UUID organizationId) {
        getOwned(storefrontId, organizationId);
        exceptionRepository.findByStorefrontIdAndDate(storefrontId, date).ifPresent(exceptionRepository::delete);
    }

    /**
     * The open intervals that start on {@code date}. A storefront override wins; otherwise a holiday
     * (of any type) means closed; otherwise the weekly hours for that weekday. An interval that runs
     * past midnight is listed on the day it starts. The weekday of the result is that of {@code date}.
     */
    @Transactional(readOnly = true)
    public List<OpeningPeriod> hoursOn(UUID storefrontId, LocalDate date) {
        int dayOfWeek = date.getDayOfWeek().getValue();
        Optional<StorefrontHourException> override = exceptionRepository.findByStorefrontIdAndDate(storefrontId, date);
        if (override.isPresent()) {
            StorefrontHourException exception = override.get();
            if (exception.isClosed()) {
                return List.of();
            }
            if (!exception.getPeriods().isEmpty()) {
                return exception.getPeriods().stream()
                    .map(p -> new OpeningPeriod(dayOfWeek, p.getOpensAt(), p.getClosesAt()))
                    .sorted(Comparator.comparing(OpeningPeriod::getOpensAt))
                    .toList();
            }
        } else if (holidayRepository.existsById(date)) {
            return List.of();
        }
        Storefront storefront = storefrontRepository.findById(storefrontId).orElseThrow(() -> new NotFoundException("Storefront " + storefrontId + " not found.", "No se pudo encontrar la sucursal seleccionada."));
        return storefront.getHours().stream()
            .filter(p -> p.getDayOfWeek() == dayOfWeek)
            .sorted(Comparator.comparing(OpeningPeriod::getOpensAt))
            .toList();
    }

    /** Intervals within one date may not overlap; the last one may run past midnight. */
    private static void checkNoOverlap(List<TimeRangeRequest> ranges) {
        List<int[]> spans = new ArrayList<>();
        for (TimeRangeRequest range : ranges) {
            int opens = range.opensAt().getHour() * 60 + range.opensAt().getMinute();
            int closes = range.closesAt().getHour() * 60 + range.closesAt().getMinute();
            int duration = closes > opens ? closes - opens : closes - opens + MINUTES_PER_DAY;
            spans.add(new int[] { opens, opens + duration });
        }
        spans.sort(Comparator.comparingInt(span -> span[0]));
        for (int i = 0; i + 1 < spans.size(); i++) {
            if (spans.get(i)[1] > spans.get(i + 1)[0]) {
                throw new BadRequestException("Overlapping hours on one date.", "Los horarios de un mismo día no pueden superponerse.");
            }
        }
    }

    private Storefront getOwned(UUID id, UUID organizationId) {
        return storefrontRepository
            .findByIdAndOrganizationId(id, organizationId)
            .orElseThrow(() -> new NotFoundException("No se pudo encontrar el local con ID " + id + ".", "No se pudo encontrar la sucursal seleccionada."));
    }
}
