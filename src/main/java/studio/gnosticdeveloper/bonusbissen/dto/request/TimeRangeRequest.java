package studio.gnosticdeveloper.bonusbissen.dto.request;

import com.fasterxml.jackson.annotation.JsonFormat;
import jakarta.validation.constraints.NotNull;
import java.time.LocalTime;

/** An open interval within one day, times as "HH:mm". */
public record TimeRangeRequest(
    @NotNull @JsonFormat(pattern = "HH:mm") LocalTime opensAt,
    @NotNull @JsonFormat(pattern = "HH:mm") LocalTime closesAt
) {}
