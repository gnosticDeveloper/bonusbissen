package studio.gnosticdeveloper.bonusbissen.entity;

/** How a date became a holiday. Every type is treated as closed by default. */
public enum HolidayType {
    /** Fixed national holiday ("inamovible"). */
    FIXED,
    /** National holiday that is moved to a nearby Monday ("trasladable"). */
    MOVABLE,
    /** Tourist bridge day, a non-working day set by decree ("puente"). */
    BRIDGE
}
