package studio.gnosticdeveloper.bonusbissen.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.util.List;

/**
 * A dish and its option groups. On update the groups describe the dish's full list ({@code null} leaves them
 * untouched, an empty list clears them), but existing groups and options are edited in place so their ids
 * stay stable and saved carts keep working. A group or option is matched to an existing one by its
 * {@code id} when sent, otherwise by name; anything unmatched is created, and existing ones not mentioned
 * are removed.
 */
public record MenuItemRequest(
    @NotBlank @Size(max = 160) String name,
    @Size(max = 2000) String description,
    @NotNull @PositiveOrZero @DecimalMax("9999999999.99") BigDecimal price,
    Boolean available,
    @PositiveOrZero Integer position,
    @Size(max = 20) List<@NotNull @Valid MenuOptionGroupRequest> optionGroups
) {}
