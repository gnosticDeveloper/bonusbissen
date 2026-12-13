package studio.gnosticdeveloper.bonusbissen.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;

/**
 * The service checks {@code minSelect <= maxSelect <= options.size()}. {@code id} is optional: on an item
 * update it names the existing group to edit in place; without it the group is matched by name.
 */
public record MenuOptionGroupRequest(
    UUID id,
    @NotBlank @Size(max = 120) String name,
    @NotNull @PositiveOrZero Integer minSelect,
    @NotNull @PositiveOrZero Integer maxSelect,
    @NotNull @Size(min = 1, max = 50) List<@NotNull @Valid MenuOptionRequest> options
) {
    public MenuOptionGroupRequest(String name, Integer minSelect, Integer maxSelect, List<MenuOptionRequest> options) {
        this(null, name, minSelect, maxSelect, options);
    }
}
