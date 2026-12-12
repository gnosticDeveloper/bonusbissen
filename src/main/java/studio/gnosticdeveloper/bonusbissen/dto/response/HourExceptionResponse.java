package studio.gnosticdeveloper.bonusbissen.dto.response;

import java.time.LocalDate;
import java.util.Comparator;
import java.util.List;
import studio.gnosticdeveloper.bonusbissen.entity.ExceptionPeriod;
import studio.gnosticdeveloper.bonusbissen.entity.StorefrontHourException;

public record HourExceptionResponse(LocalDate date, boolean closed, List<TimeRangeResponse> hours) {
    public static HourExceptionResponse from(StorefrontHourException e) {
        return new HourExceptionResponse(
            e.getDate(),
            e.isClosed(),
            e.getPeriods().stream().sorted(Comparator.comparing(ExceptionPeriod::getOpensAt)).map(TimeRangeResponse::from).toList()
        );
    }
}
