package studio.gnosticdeveloper.bonusbissen.dto.response;

import java.time.LocalDate;
import studio.gnosticdeveloper.bonusbissen.entity.Holiday;
import studio.gnosticdeveloper.bonusbissen.entity.HolidayType;

public record HolidayResponse(LocalDate date, String name, HolidayType type) {
    public static HolidayResponse from(Holiday h) {
        return new HolidayResponse(h.getDate(), h.getName(), h.getType());
    }
}
