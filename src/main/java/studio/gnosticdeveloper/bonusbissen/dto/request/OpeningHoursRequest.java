package studio.gnosticdeveloper.bonusbissen.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

/** A storefront's whole weekly schedule, replacing the current one. An empty list means no schedule. */
public record OpeningHoursRequest(@NotNull @Size(max = 28) List<@NotNull @Valid OpeningPeriodRequest> hours) {}
