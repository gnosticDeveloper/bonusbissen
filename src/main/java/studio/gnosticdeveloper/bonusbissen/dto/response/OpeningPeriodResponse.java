package studio.gnosticdeveloper.bonusbissen.dto.response;

import com.fasterxml.jackson.annotation.JsonFormat;
import java.time.LocalTime;
import studio.gnosticdeveloper.bonusbissen.entity.OpeningPeriod;

public record OpeningPeriodResponse(
    int dayOfWeek,
    @JsonFormat(pattern = "HH:mm") LocalTime opensAt,
    @JsonFormat(pattern = "HH:mm") LocalTime closesAt
) {
    public static OpeningPeriodResponse from(OpeningPeriod p) {
        return new OpeningPeriodResponse(p.getDayOfWeek(), p.getOpensAt(), p.getClosesAt());
    }
}
