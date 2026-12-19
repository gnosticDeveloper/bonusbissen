package studio.gnosticdeveloper.bonusbissen.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;
import studio.gnosticdeveloper.bonusbissen.config.TimeConfig;
import studio.gnosticdeveloper.bonusbissen.dto.response.OpenStatusResponse;
import studio.gnosticdeveloper.bonusbissen.dto.response.OpenStatusResponse.DayKind;
import studio.gnosticdeveloper.bonusbissen.dto.response.OpenStatusResponse.State;
import studio.gnosticdeveloper.bonusbissen.dto.response.TimeRangeResponse;
import studio.gnosticdeveloper.bonusbissen.entity.ExceptionPeriod;
import studio.gnosticdeveloper.bonusbissen.entity.Holiday;
import studio.gnosticdeveloper.bonusbissen.entity.HolidayType;
import studio.gnosticdeveloper.bonusbissen.entity.OpeningPeriod;
import studio.gnosticdeveloper.bonusbissen.entity.Storefront;
import studio.gnosticdeveloper.bonusbissen.entity.StorefrontHourException;
import studio.gnosticdeveloper.bonusbissen.repository.HolidayRepository;
import studio.gnosticdeveloper.bonusbissen.repository.StorefrontHourExceptionRepository;

class OpenStatusServiceTest {

    // 2030-01-07 is a Monday (ISO day 1).
    private static final LocalDate MONDAY = LocalDate.of(2030, 1, 7);

    private final HolidayRepository holidayRepository = mock(HolidayRepository.class);
    private final StorefrontHourExceptionRepository exceptionRepository = mock(StorefrontHourExceptionRepository.class);

    private OpenStatusResponse statusAt(LocalDateTime now, Storefront storefront) {
        Clock clock = Clock.fixed(now.atZone(TimeConfig.BUSINESS_ZONE).toInstant(), TimeConfig.BUSINESS_ZONE);
        return new OpenStatusService(holidayRepository, exceptionRepository, clock).statusOf(List.of(storefront)).get(storefront.getId());
    }

    private static Storefront storefront(OpeningPeriod... hours) {
        Storefront storefront = new Storefront();
        storefront.setId(UUID.randomUUID());
        storefront.setHours(new ArrayList<>(List.of(hours)));
        return storefront;
    }

    private static OpeningPeriod period(int day, String opens, String closes) {
        return new OpeningPeriod(day, LocalTime.parse(opens), LocalTime.parse(closes));
    }

    private static OffsetDateTime at(LocalDate date, String time) {
        return date.atTime(LocalTime.parse(time)).atZone(TimeConfig.BUSINESS_ZONE).toOffsetDateTime();
    }

    private static StorefrontHourException override(Storefront storefront, LocalDate date, boolean closed, String... range) {
        StorefrontHourException exception = new StorefrontHourException();
        exception.setStorefront(storefront);
        exception.setDate(date);
        exception.setClosed(closed);
        if (range.length == 2) {
            exception.getPeriods().add(new ExceptionPeriod(LocalTime.parse(range[0]), LocalTime.parse(range[1])));
        }
        return exception;
    }

    private void holidayOn(LocalDate date) {
        when(holidayRepository.findByDateBetweenOrderByDate(any(), any()))
            .thenReturn(List.of(new Holiday(date, "Feriado", HolidayType.FIXED, OffsetDateTime.now())));
    }

    @Test
    void storefrontsWithoutScheduleOrOnlineAreUnknownWithoutQueries() {
        Storefront online = storefront(period(1, "09:00", "18:00"));
        online.setOnline(true);

        assertThat(statusAt(MONDAY.atTime(10, 0), storefront()).state()).isEqualTo(State.UNKNOWN);
        assertThat(statusAt(MONDAY.atTime(10, 0), online).state()).isEqualTo(State.UNKNOWN);
        verifyNoInteractions(holidayRepository, exceptionRepository);
    }

    @Test
    void splitShiftIsClosedBetweenShiftsAndReportsTheNextOpening() {
        Storefront storefront = storefront(period(1, "09:00", "13:00"), period(1, "16:00", "20:00"));

        OpenStatusResponse open = statusAt(MONDAY.atTime(10, 0), storefront);
        assertThat(open.state()).isEqualTo(State.OPEN);
        assertThat(open.closesAt()).isEqualTo(at(MONDAY, "13:00"));

        OpenStatusResponse between = statusAt(MONDAY.atTime(14, 0), storefront);
        assertThat(between.state()).isEqualTo(State.CLOSED);
        assertThat(between.nextOpensAt()).isEqualTo(at(MONDAY, "16:00"));
        assertThat(between.today().kind()).isEqualTo(DayKind.REGULAR);
        assertThat(between.today().hours()).containsExactly(
            new TimeRangeResponse(LocalTime.of(9, 0), LocalTime.of(13, 0)),
            new TimeRangeResponse(LocalTime.of(16, 0), LocalTime.of(20, 0))
        );

        // After Monday's last shift, the next opening is a week later.
        assertThat(statusAt(MONDAY.atTime(21, 0), storefront).nextOpensAt()).isEqualTo(at(MONDAY.plusDays(7), "09:00"));
    }

    @Test
    void anIntervalFromYesterdayRunningPastMidnightKeepsItOpen() {
        Storefront storefront = storefront(period(7, "20:00", "02:00"));

        OpenStatusResponse status = statusAt(MONDAY.atTime(1, 0), storefront);

        assertThat(status.state()).isEqualTo(State.OPEN);
        assertThat(status.closesAt()).isEqualTo(at(MONDAY, "02:00"));
        // Nothing starts on Monday itself.
        assertThat(status.today().hours()).isEmpty();
    }

    @Test
    void backToBackIntervalsCloseAtTheEndOfTheLastOne() {
        Storefront storefront = storefront(period(1, "09:00", "13:00"), period(1, "13:00", "18:00"));

        assertThat(statusAt(MONDAY.atTime(12, 0), storefront).closesAt()).isEqualTo(at(MONDAY, "18:00"));
    }

    @Test
    void openAroundTheClockHasNoClosingTime() {
        Storefront storefront = storefront(IntStream.rangeClosed(1, 7).mapToObj(day -> period(day, "00:00", "00:00")).toArray(OpeningPeriod[]::new));

        OpenStatusResponse status = statusAt(MONDAY.atTime(3, 0), storefront);

        assertThat(status.state()).isEqualTo(State.OPEN);
        assertThat(status.closesAt()).isNull();
    }

    @Test
    void anOpeningThatEndsOnTheLastDayLookedAtStillReportsWhenItCloses() {
        // Open around the clock all week, but next Monday (7 days after "now") only until 03:00.
        Storefront storefront = storefront(IntStream.rangeClosed(1, 7).mapToObj(day -> period(day, "00:00", "00:00")).toArray(OpeningPeriod[]::new));
        LocalDate nextMonday = MONDAY.plusDays(7);
        when(exceptionRepository.findByStorefrontIdInAndDateBetween(any(), any(), any())).thenReturn(List.of(override(storefront, nextMonday, false, "00:00", "03:00")));

        OpenStatusResponse status = statusAt(MONDAY.atTime(10, 0), storefront);

        assertThat(status.state()).isEqualTo(State.OPEN);
        assertThat(status.closesAt()).isEqualTo(at(nextMonday, "03:00"));
    }

    @Test
    void aHolidayClosesByDefault() {
        Storefront storefront = storefront(period(1, "09:00", "18:00"), period(2, "09:00", "18:00"));
        holidayOn(MONDAY);

        OpenStatusResponse status = statusAt(MONDAY.atTime(10, 0), storefront);

        assertThat(status.state()).isEqualTo(State.CLOSED);
        assertThat(status.nextOpensAt()).isEqualTo(at(MONDAY.plusDays(1), "09:00"));
        assertThat(status.today().kind()).isEqualTo(DayKind.HOLIDAY_CLOSED);
        assertThat(status.today().holidayName()).isEqualTo("Feriado");
        assertThat(status.today().hours()).isEmpty();
    }

    @Test
    void overridesWinOverHolidaysAndWeeklyHours() {
        Storefront storefront = storefront(period(1, "09:00", "18:00"));
        holidayOn(MONDAY);

        when(exceptionRepository.findByStorefrontIdInAndDateBetween(any(), any(), any())).thenReturn(List.of(override(storefront, MONDAY, false)));
        OpenStatusResponse keptOpen = statusAt(MONDAY.atTime(10, 0), storefront);
        assertThat(keptOpen.state()).isEqualTo(State.OPEN);
        assertThat(keptOpen.today().kind()).isEqualTo(DayKind.HOLIDAY_OPEN);

        when(exceptionRepository.findByStorefrontIdInAndDateBetween(any(), any(), any())).thenReturn(List.of(override(storefront, MONDAY, false, "11:00", "14:00")));
        OpenStatusResponse special = statusAt(MONDAY.atTime(10, 0), storefront);
        assertThat(special.state()).isEqualTo(State.CLOSED);
        assertThat(special.nextOpensAt()).isEqualTo(at(MONDAY, "11:00"));
        assertThat(special.today().kind()).isEqualTo(DayKind.SPECIAL);

        when(exceptionRepository.findByStorefrontIdInAndDateBetween(any(), any(), any())).thenReturn(List.of(override(storefront, MONDAY, true)));
        assertThat(statusAt(MONDAY.atTime(10, 0), storefront).today().kind()).isEqualTo(DayKind.CLOSED);
    }
}
