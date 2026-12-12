package studio.gnosticdeveloper.bonusbissen.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import java.util.List;

/** The service checks {@code minSelect <= maxSelect <= options.size()}. */
public record MenuOptionGroupRequest(
    @NotBlank @Size(max = 120) String name,
    @NotNull @PositiveOrZero Integer minSelect,
    @NotNull @PositiveOrZero Integer maxSelect,
    @NotNull @Size(min = 1, max = 50) List<@Valid MenuOptionRequest> options
) {}
