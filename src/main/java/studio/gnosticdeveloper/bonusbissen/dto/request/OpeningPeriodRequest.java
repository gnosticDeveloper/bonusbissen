package studio.gnosticdeveloper.bonusbissen.dto.request;

import com.fasterxml.jackson.annotation.JsonFormat;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.time.LocalTime;

/** One open interval on one ISO weekday (1 = Monday .. 7 = Sunday), times as "HH:mm". */
public record OpeningPeriodRequest(
    @Min(1) @Max(7) int dayOfWeek,
    @NotNull @JsonFormat(pattern = "HH:mm") LocalTime opensAt,
    @NotNull @JsonFormat(pattern = "HH:mm") LocalTime closesAt
) {}
