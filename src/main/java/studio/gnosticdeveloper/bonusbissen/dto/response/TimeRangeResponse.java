package studio.gnosticdeveloper.bonusbissen.dto.response;

import com.fasterxml.jackson.annotation.JsonFormat;
import java.time.LocalTime;
import studio.gnosticdeveloper.bonusbissen.entity.ExceptionPeriod;

public record TimeRangeResponse(
    @JsonFormat(pattern = "HH:mm") LocalTime opensAt,
    @JsonFormat(pattern = "HH:mm") LocalTime closesAt
) {
    public static TimeRangeResponse from(ExceptionPeriod p) {
        return new TimeRangeResponse(p.getOpensAt(), p.getClosesAt());
    }
}
