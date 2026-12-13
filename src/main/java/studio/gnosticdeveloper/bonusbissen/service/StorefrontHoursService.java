package studio.gnosticdeveloper.bonusbissen.service;

import java.time.Clock;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import studio.gnosticdeveloper.bonusbissen.dto.request.HourExceptionRequest;
import studio.gnosticdeveloper.bonusbissen.dto.request.TimeRangeRequest;
import studio.gnosticdeveloper.bonusbissen.entity.ExceptionPeriod;
import studio.gnosticdeveloper.bonusbissen.entity.Storefront;
import studio.gnosticdeveloper.bonusbissen.entity.StorefrontHourException;
import studio.gnosticdeveloper.bonusbissen.exception.BadRequestException;
import studio.gnosticdeveloper.bonusbissen.exception.NotFoundException;
import studio.gnosticdeveloper.bonusbissen.repository.StorefrontHourExceptionRepository;
import studio.gnosticdeveloper.bonusbissen.repository.StorefrontRepository;

/**
 * Per-date overrides of a storefront's weekly hours: reads, writes and validation.
 */
@Service
public class StorefrontHoursService {

    private static final int MINUTES_PER_DAY = 24 * 60;
    private static final int MAX_DAYS_AHEAD = 2 * 366;

    private final StorefrontRepository storefrontRepository;
    private final StorefrontHourExceptionRepository exceptionRepository;
    private final Clock clock;

    public StorefrontHoursService(
        StorefrontRepository storefrontRepository,
        StorefrontHourExceptionRepository exceptionRepository,
        Clock clock
    ) {
        this.storefrontRepository = storefrontRepository;
        this.exceptionRepository = exceptionRepository;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public List<StorefrontHourException> listUpcoming(UUID storefrontId, UUID organizationId) {
        getOwned(storefrontId, organizationId);
        return exceptionRepository.findByStorefrontIdAndDateGreaterThanEqualOrderByDate(storefrontId, LocalDate.now(clock));
    }

    @Transactional
    public StorefrontHourException put(UUID storefrontId, LocalDate date, HourExceptionRequest request, UUID organizationId) {
        // Locked: two writers racing to create the same date would otherwise collide on the unique (storefront, date).
        Storefront storefront = getOwned(storefrontId, organizationId, true);
        if (storefront.isOnline()) {
            throw new BadRequestException("Online storefronts have no opening hours.", "Un local online no tiene horarios de atención.");
        }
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
        getOwned(storefrontId, organizationId, true);
        exceptionRepository.findByStorefrontIdAndDate(storefrontId, date).ifPresent(exceptionRepository::delete);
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
        return getOwned(id, organizationId, false);
    }

    private Storefront getOwned(UUID id, UUID organizationId, boolean forUpdate) {
        return (forUpdate ? storefrontRepository.findByIdAndOrganizationIdForUpdate(id, organizationId) : storefrontRepository.findByIdAndOrganizationId(id, organizationId))
            .orElseThrow(() -> new NotFoundException("No se pudo encontrar el local con ID " + id + ".", "No se pudo encontrar la sucursal seleccionada."));
    }
}
