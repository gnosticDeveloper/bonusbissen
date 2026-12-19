package studio.gnosticdeveloper.bonusbissen.dto.request;

import jakarta.validation.constraints.NotNull;

/** Sold out or back on, for a dish or a single option. */
public record MenuAvailabilityRequest(@NotNull Boolean available) {}
