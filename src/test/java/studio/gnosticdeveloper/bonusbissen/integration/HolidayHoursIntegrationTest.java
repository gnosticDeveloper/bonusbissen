package studio.gnosticdeveloper.bonusbissen.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.web.client.RestClientException;
import studio.gnosticdeveloper.bonusbissen.dto.request.HourExceptionRequest;
import studio.gnosticdeveloper.bonusbissen.dto.request.OpeningPeriodRequest;
import studio.gnosticdeveloper.bonusbissen.dto.request.StorefrontCreateRequest;
import studio.gnosticdeveloper.bonusbissen.dto.request.TimeRangeRequest;
import studio.gnosticdeveloper.bonusbissen.dto.response.OpenStatusResponse;
import studio.gnosticdeveloper.bonusbissen.dto.response.OpenStatusResponse.DayKind;
import studio.gnosticdeveloper.bonusbissen.dto.response.StorefrontResponse;
import studio.gnosticdeveloper.bonusbissen.dto.response.TimeRangeResponse;
import studio.gnosticdeveloper.bonusbissen.entity.Holiday;
import studio.gnosticdeveloper.bonusbissen.entity.HolidayType;
import studio.gnosticdeveloper.bonusbissen.entity.StaffRole;
import studio.gnosticdeveloper.bonusbissen.entity.Storefront;
import studio.gnosticdeveloper.bonusbissen.repository.HolidayRepository;
import studio.gnosticdeveloper.bonusbissen.service.HolidayClient;
import studio.gnosticdeveloper.bonusbissen.service.HolidayClient.RemoteHoliday;
import studio.gnosticdeveloper.bonusbissen.service.HolidaySyncService;
import studio.gnosticdeveloper.bonusbissen.service.OpenStatusService;

class HolidayHoursIntegrationTest extends AbstractIntegrationTest {

    @MockitoBean
    private HolidayClient holidayClient;

    @Autowired
    private HolidaySyncService holidaySyncService;

    @Autowired
    private HolidayRepository holidayRepository;

    @Autowired
    private OpenStatusService openStatusService;

    @Autowired
    private Clock clock;

    private static TimeRangeRequest range(String opens, String closes) {
        return new TimeRangeRequest(LocalTime.parse(opens), LocalTime.parse(closes));
    }

    @Test
    void syncUpsertsRemovesDatesTheApiDroppedAndKeepsDataWhenTheApiFails() {
        LocalDate today = LocalDate.of(2030, 3, 1);
        when(holidayClient.fetchYear(2030)).thenReturn(List.of(
            new RemoteHoliday(LocalDate.of(2030, 5, 1), "inamovible", "Día del Trabajador"),
            new RemoteHoliday(LocalDate.of(2030, 6, 17), "trasladable", "Güemes"),
            new RemoteHoliday(LocalDate.of(2030, 7, 8), "puente", "Puente"),
            new RemoteHoliday(LocalDate.of(2030, 8, 1), "algo-nuevo", "Tipo desconocido")
        ));
        when(holidayClient.fetchYear(2031)).thenThrow(new RestClientException("api down"));

        assertThat(holidaySyncService.sync(today)).isEqualTo(3);
        assertThat(holidayRepository.findByDateBetweenOrderByDate(LocalDate.of(2030, 1, 1), LocalDate.of(2031, 12, 31)))
            .extracting(Holiday::getDate, Holiday::getType)
            .containsExactly(
                tuple(LocalDate.of(2030, 5, 1), HolidayType.FIXED),
                tuple(LocalDate.of(2030, 6, 17), HolidayType.MOVABLE),
                tuple(LocalDate.of(2030, 7, 8), HolidayType.BRIDGE)
            );

        // The government moves Güemes to the 16th, cancels the bridge, and renames May 1st.
        when(holidayClient.fetchYear(2030)).thenReturn(List.of(
            new RemoteHoliday(LocalDate.of(2030, 5, 1), "inamovible", "Fiesta del Trabajo"),
            new RemoteHoliday(LocalDate.of(2030, 6, 16), "trasladable", "Güemes")
        ));
        holidaySyncService.sync(today);
        assertThat(holidayRepository.findByDateBetweenOrderByDate(LocalDate.of(2030, 1, 1), LocalDate.of(2031, 12, 31)))
            .extracting(Holiday::getDate, Holiday::getName)
            .containsExactly(
                tuple(LocalDate.of(2030, 5, 1), "Fiesta del Trabajo"),
                tuple(LocalDate.of(2030, 6, 16), "Güemes")
            );

        // An empty answer is treated as a failure, not as "no holidays this year".
        when(holidayClient.fetchYear(2030)).thenReturn(List.of());
        holidaySyncService.sync(today);
        assertThat(holidayRepository.findByDateBetweenOrderByDate(LocalDate.of(2030, 1, 1), LocalDate.of(2030, 12, 31))).hasSize(2);
    }

    @Test
    void holidaysCloseTheStorefrontByDefaultAndAnOverrideReopensItOrChangesItsHours() {
        createEmployee("hol-admin", TEST_USER_PASSWORD, StaffRole.ADMIN);
        createEmployee("hol-cashier", TEST_USER_PASSWORD, StaffRole.CASHIER);
        String admin = loginEmployee("hol-admin", TEST_USER_PASSWORD);
        List<OpeningPeriodRequest> everyDay = IntStream.rangeClosed(1, 7)
            .mapToObj(day -> new OpeningPeriodRequest(day, LocalTime.of(9, 0), LocalTime.of(18, 0)))
            .toList();
        UUID storefrontId = restTemplate.exchange(
            baseUrl() + "/storefronts",
            HttpMethod.POST,
            authed(admin, new StorefrontCreateRequest("Feriados", false, "Av. Test 123", "CABA", "Ciudad Autónoma de Buenos Aires", null, null, everyDay, null, null, null)),
            StorefrontResponse.class
        ).getBody().id();

        // Today is the holiday, so the real rule runs end to end through the status that customers see.
        LocalDate today = LocalDate.now(clock);
        holidayRepository.save(new Holiday(today, "Feriado de prueba", HolidayType.FIXED, OffsetDateTime.now()));
        String url = baseUrl() + "/storefronts/" + storefrontId + "/hour-exceptions/" + today;
        try {
            // Default: closed on a holiday.
            assertThat(todayOf(storefrontId).kind()).isEqualTo(DayKind.HOLIDAY_CLOSED);
            assertThat(todayOf(storefrontId).hours()).isEmpty();
            assertThat(todayOf(storefrontId).holidayName()).isEqualTo("Feriado de prueba");

            // Keep open on the holiday: no hours means the regular weekly hours.
            assertThat(restTemplate.exchange(url, HttpMethod.PUT, authed(admin, new HourExceptionRequest(false, null)), String.class).getStatusCode()).isEqualTo(HttpStatus.OK);
            assertThat(todayOf(storefrontId).kind()).isEqualTo(DayKind.HOLIDAY_OPEN);
            assertThat(todayOf(storefrontId).hours()).containsExactly(new TimeRangeResponse(LocalTime.of(9, 0), LocalTime.of(18, 0)));

            // Open with special hours, replacing the earlier override.
            restTemplate.exchange(url, HttpMethod.PUT, authed(admin, new HourExceptionRequest(false, List.of(range("10:00", "14:00")))), String.class);
            assertThat(todayOf(storefrontId).kind()).isEqualTo(DayKind.SPECIAL);
            assertThat(todayOf(storefrontId).hours()).containsExactly(new TimeRangeResponse(LocalTime.of(10, 0), LocalTime.of(14, 0)));

            ResponseEntity<String> listed = restTemplate.exchange(baseUrl() + "/storefronts/" + storefrontId + "/hour-exceptions", HttpMethod.GET, authed(admin), String.class);
            assertThat(listed.getBody()).contains(today.toString()).contains("\"10:00\"");

            // A closure by the storefront's own choice.
            restTemplate.exchange(url, HttpMethod.PUT, authed(admin, new HourExceptionRequest(true, null)), String.class);
            assertThat(todayOf(storefrontId).kind()).isEqualTo(DayKind.CLOSED);
            assertThat(todayOf(storefrontId).hours()).isEmpty();

            // Removing the override restores the default.
            restTemplate.exchange(url, HttpMethod.DELETE, authed(admin), Void.class);
            assertThat(todayOf(storefrontId).kind()).isEqualTo(DayKind.HOLIDAY_CLOSED);
        } finally {
            // The holiday table is shared with every other test: leave no holiday on today's date behind.
            holidayRepository.deleteById(today);
        }
    }

    private OpenStatusResponse.Today todayOf(UUID storefrontId) {
        Storefront storefront = storefrontRepository.findById(storefrontId).orElseThrow();
        return openStatusService.statusOf(List.of(storefront)).get(storefrontId).today();
    }

    @Test
    void invalidOverridesAndNonAdminsAreRejected() {
        createEmployee("hol2-admin", TEST_USER_PASSWORD, StaffRole.ADMIN);
        createEmployee("hol2-cashier", TEST_USER_PASSWORD, StaffRole.CASHIER);
        String admin = loginEmployee("hol2-admin", TEST_USER_PASSWORD);
        String cashier = loginEmployee("hol2-cashier", TEST_USER_PASSWORD);
        UUID storefrontId = defaultStorefront().getId();
        String base = baseUrl() + "/storefronts/" + storefrontId + "/hour-exceptions/";
        LocalDate date = LocalDate.now().plusDays(60);

        assertThat(restTemplate.exchange(base + date, HttpMethod.PUT, authed(admin, new HourExceptionRequest(true, List.of(range("09:00", "10:00")))), String.class).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(restTemplate.exchange(base + date, HttpMethod.PUT, authed(admin, new HourExceptionRequest(false, List.of(range("09:00", "13:00"), range("12:00", "15:00")))), String.class).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(restTemplate.exchange(base + LocalDate.now().minusDays(1), HttpMethod.PUT, authed(admin, new HourExceptionRequest(true, null)), String.class).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(restTemplate.exchange(base + date, HttpMethod.PUT, authed(cashier, new HourExceptionRequest(true, null)), String.class).getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(restTemplate.exchange(baseUrl() + "/holidays", HttpMethod.GET, authed(cashier), String.class).getStatusCode()).isEqualTo(HttpStatus.OK);
    }
}
