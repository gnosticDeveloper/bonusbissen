package studio.gnosticdeveloper.bonusbissen.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

/** {@code position} is optional: left out, a new entry goes last and an existing one keeps its place. */
public record MenuSectionRequest(@NotBlank @Size(max = 120) String name, @PositiveOrZero Integer position) {}
