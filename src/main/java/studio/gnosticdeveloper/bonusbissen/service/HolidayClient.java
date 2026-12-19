package studio.gnosticdeveloper.bonusbissen.service;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;
import java.time.Duration;
import java.time.LocalDate;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

/** Reads a year of Argentine holidays from the public ArgentinaDatos API. */
@Component
public class HolidayClient {

    private final RestClient restClient;

    public HolidayClient(@Value("${app.holidays.base-url:https://api.argentinadatos.com/v1}") String baseUrl) {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(5));
        factory.setReadTimeout(Duration.ofSeconds(10));
        this.restClient = RestClient.builder().baseUrl(baseUrl).requestFactory(factory).build();
    }

    /** Holidays of the given year; throws a RestClientException when the API cannot be reached. */
    public List<RemoteHoliday> fetchYear(int year) {
        List<RemoteHoliday> holidays = restClient.get().uri("/feriados/{year}", year).retrieve().body(new ParameterizedTypeReference<List<RemoteHoliday>>() {});
        return holidays == null ? List.of() : holidays;
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record RemoteHoliday(
        @JsonProperty("fecha") LocalDate date,
        @JsonProperty("tipo") String type,
        @JsonProperty("nombre") String name
    ) {}
}
