package studio.gnosticdeveloper.bonusbissen.integration;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import studio.gnosticdeveloper.bonusbissen.dto.request.HourExceptionRequest;
import studio.gnosticdeveloper.bonusbissen.dto.request.OpeningHoursRequest;
import studio.gnosticdeveloper.bonusbissen.dto.request.OpeningPeriodRequest;
import studio.gnosticdeveloper.bonusbissen.dto.request.StorefrontCreateRequest;
import studio.gnosticdeveloper.bonusbissen.dto.request.StorefrontUpdateRequest;
import studio.gnosticdeveloper.bonusbissen.dto.response.OpeningPeriodResponse;
import studio.gnosticdeveloper.bonusbissen.dto.response.StorefrontResponse;
import studio.gnosticdeveloper.bonusbissen.entity.StaffRole;

class StorefrontHoursIntegrationTest extends AbstractIntegrationTest {

    private static OpeningPeriodRequest period(int day, String opens, String closes) {
        return new OpeningPeriodRequest(day, LocalTime.parse(opens), LocalTime.parse(closes));
    }

    private <T> ResponseEntity<T> create(String token, List<OpeningPeriodRequest> hours, Class<T> type) {
        return restTemplate.exchange(
            baseUrl() + "/storefronts",
            HttpMethod.POST,
            authed(token, new StorefrontCreateRequest("Con horarios", false, "Av. Test 123", "CABA", "Ciudad Autónoma de Buenos Aires", null, null, hours, null, null, null)),
            type
        );
    }

    @Test
    void splitShiftsAndOvernightHoursRoundTripSortedAndAreReplacedOnUpdate() {
        createEmployee("hrs-admin", TEST_USER_PASSWORD, StaffRole.ADMIN);
        String token = loginEmployee("hrs-admin", TEST_USER_PASSWORD);

        ResponseEntity<StorefrontResponse> created = create(token, List.of(period(5, "20:00", "02:00"), period(1, "17:00", "21:00"), period(1, "09:00", "13:00")), StorefrontResponse.class);

        assertThat(created.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(created.getBody().hours()).containsExactly(
            new OpeningPeriodResponse(1, LocalTime.of(9, 0), LocalTime.of(13, 0)),
            new OpeningPeriodResponse(1, LocalTime.of(17, 0), LocalTime.of(21, 0)),
            new OpeningPeriodResponse(5, LocalTime.of(20, 0), LocalTime.of(2, 0))
        );

        ResponseEntity<StorefrontResponse> updated = restTemplate.exchange(
            baseUrl() + "/storefronts/" + created.getBody().id(),
            HttpMethod.PATCH,
            authed(token, new StorefrontUpdateRequest("Con horarios", false, "Av. Test 123", "CABA", "Ciudad Autónoma de Buenos Aires", null, null, List.of(period(2, "08:00", "12:00")), null, null, null, null)),
            StorefrontResponse.class
        );
        assertThat(updated.getBody().hours()).containsExactly(new OpeningPeriodResponse(2, LocalTime.of(8, 0), LocalTime.of(12, 0)));
    }

    /**
     * This test exists because the frontend handles storefront information and business hours separately using two different modals. This approach helps avoid overwhelming users with too much information at once.
     */
    @Test
    void anUpdateWithoutHoursKeepsThemAndTheHoursEndpointReplacesThem() {
        createEmployee("hrs3-admin", TEST_USER_PASSWORD, StaffRole.ADMIN);
        createEmployee("hrs3-cashier", TEST_USER_PASSWORD, StaffRole.CASHIER);
        String token = loginEmployee("hrs3-admin", TEST_USER_PASSWORD);
        String cashier = loginEmployee("hrs3-cashier", TEST_USER_PASSWORD);
        String id = create(token, List.of(period(1, "09:00", "13:00")), StorefrontResponse.class).getBody().id().toString();

        ResponseEntity<StorefrontResponse> updated = restTemplate.exchange(
            baseUrl() + "/storefronts/" + id,
            HttpMethod.PATCH,
            authed(token, new StorefrontUpdateRequest("Renombrada", false, "Av. Test 123", "CABA", "Ciudad Autónoma de Buenos Aires", null, null, null, null, null, null, null)),
            StorefrontResponse.class
        );
        assertThat(updated.getBody().name()).isEqualTo("Renombrada");
        assertThat(updated.getBody().hours()).containsExactly(new OpeningPeriodResponse(1, LocalTime.of(9, 0), LocalTime.of(13, 0)));

        String hoursUrl = baseUrl() + "/storefronts/" + id + "/hours";
        ResponseEntity<StorefrontResponse> replaced = restTemplate.exchange(
            hoursUrl, HttpMethod.PUT, authed(token, new OpeningHoursRequest(List.of(period(3, "10:00", "18:00")))), StorefrontResponse.class
        );
        assertThat(replaced.getBody().hours()).containsExactly(new OpeningPeriodResponse(3, LocalTime.of(10, 0), LocalTime.of(18, 0)));

        assertThat(restTemplate.exchange(hoursUrl, HttpMethod.PUT, authed(token, new OpeningHoursRequest(List.of(period(1, "09:00", "13:00"), period(1, "12:00", "15:00")))), String.class).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(restTemplate.exchange(hoursUrl, HttpMethod.PUT, authed(token, new OpeningHoursRequest(null)), String.class).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(restTemplate.exchange(hoursUrl, HttpMethod.PUT, authed(cashier, new OpeningHoursRequest(List.of())), String.class).getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        // An empty list clears the schedule.
        assertThat(restTemplate.exchange(hoursUrl, HttpMethod.PUT, authed(token, new OpeningHoursRequest(List.of())), StorefrontResponse.class).getBody().hours()).isEmpty();
    }

    @Test
    void onlineStorefrontsHaveNoHoursAndSwitchingToOnlineClearsThem() {
        createEmployee("hrs4-admin", TEST_USER_PASSWORD, StaffRole.ADMIN);
        String token = loginEmployee("hrs4-admin", TEST_USER_PASSWORD);

        // Created online with hours: rejected. Without hours: fine.
        ResponseEntity<String> withHours = restTemplate.exchange(
            baseUrl() + "/storefronts", HttpMethod.POST,
            authed(token, new StorefrontCreateRequest("Tienda online", true, null, null, null, null, null, List.of(period(1, "09:00", "13:00")), null, null, null)), String.class
        );
        assertThat(withHours.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        UUID online = restTemplate.exchange(
            baseUrl() + "/storefronts", HttpMethod.POST,
            authed(token, new StorefrontCreateRequest("Tienda online", true, null, null, null, null, null, null, null, null, null)), StorefrontResponse.class
        ).getBody().id();
        String hoursUrl = baseUrl() + "/storefronts/" + online + "/hours";
        assertThat(restTemplate.exchange(hoursUrl, HttpMethod.PUT, authed(token, new OpeningHoursRequest(List.of(period(1, "09:00", "13:00")))), String.class).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(restTemplate.exchange(hoursUrl, HttpMethod.PUT, authed(token, new OpeningHoursRequest(List.of())), String.class).getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(restTemplate.exchange(
            baseUrl() + "/storefronts/" + online + "/hour-exceptions/" + LocalDate.now().plusDays(5), HttpMethod.PUT,
            authed(token, new HourExceptionRequest(true, null)), String.class
        ).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);

        // A physical storefront with hours that becomes online loses them, even if the update says nothing about hours.
        String physical = create(token, List.of(period(1, "09:00", "13:00")), StorefrontResponse.class).getBody().id().toString();
        ResponseEntity<StorefrontResponse> switched = restTemplate.exchange(
            baseUrl() + "/storefronts/" + physical, HttpMethod.PATCH,
            authed(token, new StorefrontUpdateRequest("Ahora online", true, null, null, null, null, null, null, null, null, null, null)), StorefrontResponse.class
        );
        assertThat(switched.getBody().online()).isTrue();
        assertThat(switched.getBody().hours()).isEmpty();
        assertThat(restTemplate.exchange(
            baseUrl() + "/storefronts/" + physical, HttpMethod.PATCH,
            authed(token, new StorefrontUpdateRequest("Ahora online", true, null, null, null, null, null, List.of(period(2, "08:00", "12:00")), null, null, null, null)), String.class
        ).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    void overlapsWithinADayOrSpillingPastMidnightAreRejected() {
        createEmployee("hrs2-admin", TEST_USER_PASSWORD, StaffRole.ADMIN);
        String token = loginEmployee("hrs2-admin", TEST_USER_PASSWORD);

        assertThat(create(token, List.of(period(1, "09:00", "13:00"), period(1, "12:00", "15:00")), String.class).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        // Monday 20:00-02:00 runs into Tuesday 01:00.
        assertThat(create(token, List.of(period(1, "20:00", "02:00"), period(2, "01:00", "05:00")), String.class).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        // Sunday overnight wraps into Monday's morning.
        assertThat(create(token, List.of(period(7, "22:00", "03:00"), period(1, "02:00", "06:00")), String.class).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(create(token, List.of(period(8, "09:00", "13:00")), String.class).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        // Back-to-back is fine, and so is no schedule at all.
        assertThat(create(token, List.of(period(1, "09:00", "13:00"), period(1, "13:00", "15:00")), String.class).getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(create(token, null, StorefrontResponse.class).getBody().hours()).isEmpty();
    }
}
