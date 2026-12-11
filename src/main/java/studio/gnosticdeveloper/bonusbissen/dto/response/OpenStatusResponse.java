package studio.gnosticdeveloper.bonusbissen.dto.response;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

/**
 * Whether a storefront is open at the moment of the request, in Argentine time, after holidays and
 * the storefront's own date overrides. {@code UNKNOWN}: an online storefront or one with no weekly
 * schedule, for which no label is shown.
 *
 * @param closesAt    when the current opening ends; null when closed, or when it does not end within the next week
 * @param nextOpensAt when a closed storefront opens next; null when open, or nothing within the next week
 * @param today       today's hours and why they differ from the weekly ones; null when {@code UNKNOWN}
 */
public record OpenStatusResponse(State state, OffsetDateTime closesAt, OffsetDateTime nextOpensAt, Today today) {

    public enum State { OPEN, CLOSED, UNKNOWN }

    /** What sets today's hours. */
    public enum DayKind {
        /** The weekly hours (none on a weekday the storefront doesn't open). */
        REGULAR,
        /** A holiday, closed by default. */
        HOLIDAY_CLOSED,
        /** A holiday the storefront chose to open with its weekly hours. */
        HOLIDAY_OPEN,
        /** Special hours set for today. */
        SPECIAL,
        /** Closed today by the storefront's choice. */
        CLOSED
    }

    /** {@code hours} are the intervals starting today; {@code holidayName} is set when today is a holiday. */
    public record Today(LocalDate date, DayKind kind, String holidayName, List<TimeRangeResponse> hours) {}

    public static final OpenStatusResponse UNKNOWN = new OpenStatusResponse(State.UNKNOWN, null, null, null);
}
