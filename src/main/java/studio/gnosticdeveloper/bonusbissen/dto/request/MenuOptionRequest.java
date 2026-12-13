package studio.gnosticdeveloper.bonusbissen.dto.request;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.util.UUID;

/** {@code id} is optional: on an item update it names the existing option to edit in place; without it the option is matched by name. */
public record MenuOptionRequest(
    UUID id,
    @NotBlank @Size(max = 120) String name,
    @PositiveOrZero @DecimalMax("9999999999.99") BigDecimal priceDelta,
    Boolean available
) {
    public MenuOptionRequest(String name, BigDecimal priceDelta, Boolean available) {
        this(null, name, priceDelta, available);
    }
}
