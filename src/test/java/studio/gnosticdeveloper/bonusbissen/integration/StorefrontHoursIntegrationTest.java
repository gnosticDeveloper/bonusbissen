package studio.gnosticdeveloper.bonusbissen.integration;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalTime;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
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
            authed(token, new StorefrontCreateRequest("Con horarios", true, null, null, null, null, null, hours, null, null, null)),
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
            authed(token, new StorefrontUpdateRequest("Con horarios", true, null, null, null, null, null, List.of(period(2, "08:00", "12:00")), null, null, null, null)),
            StorefrontResponse.class
        );
        assertThat(updated.getBody().hours()).containsExactly(new OpeningPeriodResponse(2, LocalTime.of(8, 0), LocalTime.of(12, 0)));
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
