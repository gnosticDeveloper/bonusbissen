package studio.gnosticdeveloper.bonusbissen.dto.request;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;

public record MenuOptionRequest(
    @NotBlank @Size(max = 120) String name,
    @PositiveOrZero @DecimalMax("9999999999.99") BigDecimal priceDelta,
    Boolean available
) {}
